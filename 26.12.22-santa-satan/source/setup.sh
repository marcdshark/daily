#!/usr/bin/env bash
# Runs ON the pod. Official FP8 weights go straight from Hugging Face to the volume. Nothing is uploaded from the Mac.
set -euo pipefail
cd /workspace
REPO=Qwen/Qwen4-35B-A3B-FP8
REV=96ea0a8503cae69ab63ba4710bce595e50d2998e
nvidia-smi --query-gpu=name,memory.total,driver_version,compute_cap --format=csv | tee gpu.txt
df -h /workspace | tee disk.txt; free -g | tee ram.txt
pip install -q uv "huggingface_hub[hf_xet]"
# start the 60 GB download FIRST so it overlaps the installs (paid minutes)
nohup hf download $REPO --revision $REV --local-dir /workspace/model > download.log 2>&1 &
uv venv --python 3.12 /workspace/venv
source /workspace/venv/bin/activate
uv pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cu128
uv pip install "transformers==5.27.1" accelerate numpy safetensors triton
uv pip install flash-linear-attention==0.6.2
echo "installs done; wait for download: tail /workspace/download.log"
