# Runs ON the pod. Prefill only, batch 1, no padding. Hooks the model's own router (mlp.gate) and keeps its returned indices.
import json, sys, torch
from transformers import AutoModelForCausalLM, AutoTokenizer, AutoConfig
P = "/workspace/model"
fixed = json.load(open(sys.argv[1]))            # committed before the run: letter, names, bare words
cfg = AutoConfig.from_pretrained(P).text_config
tok = AutoTokenizer.from_pretrained(P)
model = AutoModelForCausalLM.from_pretrained(P, dtype=torch.bfloat16, device_map={"": 0}, experts_implementation="grouped_mm").eval()
gates = [m for m in model.modules() if type(m).__name__ == 'Qwen4MoeTextTopKRouter']  # the model's own router modules, in layer order
assert len(gates) == cfg.num_hidden_layers

store = {}
def hook(i):
    def f(mod, inp, out):
        store[i] = out[2].detach().cpu()        # router_indices (seq, k), as the module returned them
    return f

def run(text, hooked):
    ids = tok(text, return_tensors="pt", add_special_tokens=False).input_ids.to(0)
    hs = [g.register_forward_hook(hook(i)) for i, g in enumerate(gates)] if hooked else []
    store.clear()
    with torch.no_grad():
        logits = model(ids).logits.float().cpu()
    for h in hs: h.remove()
    return ids[0].tolist(), logits, ([store[i].tolist() for i in range(len(gates))] if hooked else None)

out = {"repo": fixed["repo"], "revision": fixed["revision"], "k": cfg.num_experts_per_tok, "experts": cfg.num_experts,
       "layers": len(gates), "norm_topk_prob": cfg.norm_topk_prob, "runs": {}}
texts = dict(fixed["bare"]); texts.update(fixed["letters"])
for name, text in texts.items():
    ids, u1, _ = run(text, False)          # rule.md: unhooked twice first
    _, u2, _ = run(text, False)
    _, hk, routes = run(text, True)
    tol = (u1 - u2).abs().max().item()     # 0.0 if bitwise equal
    dh = max((hk - u1).abs().max().item(), (hk - u2).abs().max().item())
    ok = dh == 0.0 if tol == 0.0 else dh <= tol
    out["runs"][name] = {"text": text, "ids": ids, "pieces": [tok.decode([i]) for i in ids], "routes": routes,
                         "unhooked_diff": tol, "hooked_diff": dh, "equal_by_rule": ok}
    print(name, len(ids), "pieces | unhooked diff", tol, "| hooked diff", dh, "| ok", ok, flush=True)
    assert ok, "equal-logits rule failed: stop, terminate the pod, report"
json.dump(out, open("/workspace/routing.json", "w"))
