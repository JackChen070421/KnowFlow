"""Task-2 observation vocabulary. Keys denote operations, not students or rubric scores."""

from typing import NamedTuple


class Skill(NamedTuple):
    root: str
    label: str
    probes: str
    alternative: str = ""


# Diagnostic probes are candidates for the teaching layer. Never sample answers by student ID.
SKILLS = {
    "bracket": Skill(
        "T01I2",
        "负号去括号时，第二项没有随之变号",
        "Q009 Q015 Q057 Q061",
        "检查同一步后续化简是否成立，并在单独的去括号题中核对，区分移项与展开错误",
    ),
    "distribute": Skill("T01I2", "分配律展开时漏乘括号内的一项", "Q005 Q022 Q064 Q066"),
    "combine": Skill("T01I2", "合并同类项后的系数或常数不符", "Q004 Q012 Q017 Q057"),
    "transfer": Skill(
        "T02I1",
        "移项后对应项的符号不符",
        "Q022 Q055 Q063",
        "核对移项前的式子，区分原式展开错误和跨等号或不等号的符号错误",
    ),
    "denominator": Skill("T02I1", "去分母时得到的式子与同乘结果不符", "Q025 Q058 Q063"),
    "quotient": Skill(
        "T00I2",
        "除以负数时商的正负号错误",
        "Q073 Q074 Q055 Q061",
        "将商的正负与不等号方向分开核对，结合独立除法或方程中的负系数求解排查",
    ),
    "flip": Skill(
        "T03I1",
        "两边同除以负数时不等号未反向",
        "Q043 Q061 Q062 Q063",
        "单独核对商的符号和除数，排查有理数除法错误",
    ),
    "negate": Skill("T03I1", "取相反数后大小关系判断错误", "Q042 Q043"),
    "positive": Skill("T03I1", "同除以正数后误改了不等号方向", "Q038 Q040"),
    "join": Skill(
        "T03I2",
        "将两个条件的交集写成并集",
        "Q045 Q046 Q049 Q064",
        "按学生自己求出的两个区间检查交集，排除前一步算错边界的影响",
    ),
    "endpoint": Skill("T03I2", "交集的端点取舍错误", "Q047 Q049 Q064"),
    "numberline": Skill("T03I1", "数轴端点或射线方向与解集不匹配", "Q040"),
    "minus": Skill("T00I1", "减负数时未转化为加相反数", "Q067 Q068 Q071"),
    "addition": Skill("T00I1", "有理数加减的符号或数值计算错误", "Q069 Q070 Q071"),
    "product": Skill("T00I2", "有理数乘积参与运算后的符号不符", "Q072 Q076"),
    "precedence": Skill("T00I2", "混合运算未先算乘除", "Q076"),
    "power": Skill("T00I2", "负数乘方的结果错误", "Q075"),
    "eliminate": Skill("T02I2", "加减消元后所得关系不符", "Q028 Q060"),
    "substitute": Skill("T02I2", "代入消元时替换关系或系数错误", "Q031 Q059"),
    "back": Skill("T02I2", "回代时求另一个未知数的运算有误", "Q028 Q031 Q060"),
    "model": Skill("T01I1", "数量关系与所列代数式不符", "Q001 Q006 Q014"),
    "system": Skill("T02I3", "对象和系数或总量的对应关系错误", "Q034 Q036"),
    "constraint": Skill("T03I3", "列式中的范围或数量关系与实际限制不符", "Q050 Q052 Q066"),
    "meaning": Skill("T03I3", "缺少对实际取值或整数边界的说明", "Q052 Q066"),
    "explain": Skill("T01I3", "未用化简结果说明一般性结论", "Q011 Q018"),
    "check": Skill("T02I1", "求解后未按要求给出检验", "Q022 Q025"),
    "check_system": Skill("T02I2", "方程组解答缺少核验", "Q031"),
    "check_model": Skill("T02I3", "应用题结果未充分解释或检验", "Q034 Q036"),
    "unit": Skill("T01I1", "表达式正确但漏写单位", "Q006 Q014"),
    "copy": Skill("T01I2", "过程已正确化简，誊写最终结果时符号改变", "Q009 Q015"),
    "like": Skill("T01I2", "同类项识别错误", "Q003 Q008"),
}

BOOKS = {"T00": "B07", "T01": "B05", "T02": "B06", "T03": "B02"}


def definition(skill, root, materials):
    if skill in SKILLS:
        return SKILLS[skill]
    mid = skill.split(".")[1]
    # The rubric is only a location to revisit, not a proven mathematical cause.
    item = materials[mid]
    label = item["rubric"][int(skill.split(".")[2]) - 1]["label"]
    description = (
        "最终答案与参考结果不一致，具体出错步骤不明"
        if len(item["rubric"]) == 1
        else f"在“{label}”失分，具体原因待核实"
    )
    return Skill(
        root,
        f"{mid} {description}",
        mid,
        "仅有答案或评分点，尚不能排除其他解法、书写及评分差异",
    )
