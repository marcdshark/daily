# Recomputes the shares from data/routing.json: for each piece of the letter, the share of the
# 40 x 8 expert picks that are the same in the "Dear Santa" and "Dear Satan" runs.
import json
d = json.load(open('data/routing.json'))
a, b = d['runs']['letter_Santa'], d['runs']['letter_Satan']
for p, piece in enumerate(a['pieces']):
    same = sum(len(set(a['routes'][l][p]) & set(b['routes'][l][p])) for l in range(d['layers']))
    print(f"{piece!r:>10} {100 * same / (d['layers'] * d['k']):6.2f}%")
