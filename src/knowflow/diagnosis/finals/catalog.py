"""Review checklist, never a rule for crediting unwritten work.

An empty tuple means result-only: the item alone does not isolate a tracked
operation. Each actual assessment must supply its own evidence.
"""

_ITEMS = {
    1: "model",
    2: "",
    3: "like",
    4: "combine",
    5: "distribute",
    6: "model distribute combine unit",
    7: "",
    8: "like",
    9: "distribute bracket combine copy",
    10: "bracket",
    11: "combine explain",
    12: "combine",
    13: "",
    14: "model combine unit",
    15: "distribute bracket combine copy",
    16: "bracket combine",
    17: "combine",
    18: "distribute bracket combine explain",
    19: "transfer",
    20: "",
    21: "",
    22: "distribute transfer combine addition check",
    23: "transfer",
    24: "transfer",
    25: "denominator distribute combine transfer check",
    26: "check",
    27: "",
    28: "eliminate back check_system",
    29: "eliminate",
    30: "back",
    31: "substitute back check_system",
    32: "substitute",
    33: "system",
    34: "system eliminate substitute check_model",
    35: "eliminate",
    36: "system eliminate substitute check_model",
    37: "transfer",
    38: "positive",
    39: "transfer",
    40: "transfer positive numberline",
    41: "flip quotient",
    42: "negate",
    43: "transfer quotient flip check",
    44: "join endpoint",
    45: "join endpoint",
    46: "transfer positive join endpoint",
    47: "join endpoint",
    48: "join",
    49: "transfer positive quotient flip join endpoint",
    50: "constraint",
    51: "constraint",
    52: "constraint transfer positive meaning",
    53: "transfer positive endpoint",
    54: "constraint transfer join endpoint",
    55: "distribute bracket combine transfer quotient",
    56: "bracket transfer combine quotient",
    57: "distribute bracket combine transfer",
    58: "denominator distribute bracket combine transfer quotient",
    59: "substitute bracket combine transfer quotient back",
    60: "eliminate addition back quotient",
    61: "bracket transfer addition quotient flip positive",
    62: "distribute combine transfer addition quotient flip positive",
    63: "denominator combine transfer addition quotient flip positive",
    64: "distribute transfer quotient flip join endpoint",
    65: "distribute transfer quotient flip join endpoint",
    66: "constraint distribute combine transfer positive meaning",
    67: "minus",
    68: "minus",
    69: "addition",
    70: "addition",
    71: "minus addition",
    72: "product",
    73: "quotient",
    74: "quotient",
    75: "power",
    76: "precedence product minus addition",
}
PLAN = {f"Q{k:03}": tuple(v.split()) for k, v in _ITEMS.items()}

RANK = {"error": 4, "correct": 3, "indirect": 2, "unresolved": 1, "unobserved": 0}


def operations(key, evidence):
    states = dict.fromkeys(PLAN.get(key, ()), "unobserved")
    for o in evidence:
        skill = o["skill"]
        if skill.startswith("review."):
            continue
        if RANK[o["verdict"]] > RANK[states.get(skill, "unobserved")]:
            states[skill] = o["verdict"]
    if any(o["verdict"] == "unresolved" for o in evidence):
        for skill in states:
            if states[skill] == "unobserved" and len(states) == 1:
                states[skill] = "unresolved"
    return states
