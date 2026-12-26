"""Builds src/engine/__fixtures__/reference-montecarlo.json from the OLD pygame engine (Claude version/calculator.py).

The old engine is an independent implementation (random simulation), so agreeing with it is real evidence that the new
exact solver is right. It is only read, never modified. Run again only if the reference cases change:

    py -3.13 -B scripts/make_reference.py
"""
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
OLD = os.path.abspath(os.path.join(HERE, "..", "..", "Claude version"))
sys.path.insert(0, OLD)
import calculator as mc  # noqa: E402

SIMS = 150_000
SEED = 20261218
WEAPON_RAMP_OF_OLD_ENGINE = 0.055   # the new engine must be told to use the old ramp for this comparison

# (name, objectives [(kind, copies)], character start, weapon start)
CASES = [
    ("character C0 from scratch", [("character", 1)], dict(pity=0, guaranteed=False, lost=0), dict(pity=0, fatePoints=0, guaranteed=False)),
    ("character C2, pity 40, guaranteed, 1 lost", [("character", 3)], dict(pity=40, guaranteed=True, lost=1), dict(pity=0, fatePoints=0, guaranteed=False)),
    ("character C6", [("character", 7)], dict(pity=20, guaranteed=False, lost=3), dict(pity=0, fatePoints=0, guaranteed=False)),
    ("weapon R1 from scratch", [("weapon", 1)], dict(pity=0, guaranteed=False, lost=0), dict(pity=0, fatePoints=0, guaranteed=False)),
    ("weapon R2, pity 30, 1 fate point", [("weapon", 2)], dict(pity=0, guaranteed=False, lost=0), dict(pity=30, fatePoints=1, guaranteed=False)),
    ("weapon R1, guaranteed featured", [("weapon", 1)], dict(pity=0, guaranteed=False, lost=0), dict(pity=65, fatePoints=0, guaranteed=True)),
    ("character C1 then weapon R1", [("character", 2), ("weapon", 1)], dict(pity=70, guaranteed=False, lost=2), dict(pity=10, fatePoints=0, guaranteed=False)),
    ("weapon R1, character C0, weapon R1, character C1", [("weapon", 1), ("character", 1), ("weapon", 1), ("character", 2)],
     dict(pity=55, guaranteed=True, lost=2), dict(pity=40, fatePoints=0, guaranteed=True)),
]

cases = []
for name, objectives, char, weapon in CASES:
    t0 = time.perf_counter()
    cfg = mc.Config(
        nb_pull=100, nb_test=SIMS,
        objectives=tuple(mc.Objective(mc.KIND_CHARACTER if k == "character" else mc.KIND_WEAPON, c) for k, c in objectives),
        character=mc.CharacterState(pity_5=char["pity"], garanty_5=char["guaranteed"], lost_5050=char["lost"]),
        weapon=mc.WeaponState(pity_5=weapon["pity"], garanty_5=weapon["guaranteed"], fate_points=weapon["fatePoints"]),
    )
    res = mc.run(cfg, seed=SEED)
    checks = []
    for m in range(sum(c for _, c in objectives)):
        for q in (0.1, 0.5, 0.9):
            pulls = res.pulls_for(q, m)
            checks.append({"milestone": m, "pulls": pulls, "p": res.prob_within(pulls, m)})
    cases.append({"name": name, "objectives": [{"kind": k, "copies": c} for k, c in objectives],
                  "character": char, "weapon": weapon, "checks": checks})
    print(f"{name}: {time.perf_counter() - t0:.0f}s", flush=True)

out = os.path.join(HERE, "..", "src", "engine", "__fixtures__", "reference-montecarlo.json")
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "w", encoding="utf-8") as fh:
    json.dump({"source": "Claude version/calculator.py (random simulation)", "sims": SIMS, "seed": SEED,
               "weaponRamp": WEAPON_RAMP_OF_OLD_ENGINE, "cases": cases}, fh, indent=1)
print("written", os.path.abspath(out))
