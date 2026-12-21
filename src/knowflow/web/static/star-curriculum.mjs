// Teaching metadata only. No question bodies, solutions, scores or learner records.
// Source: the authored finals concept map. The relations remain draft teaching aids.
const nodes=[
 {"node_id":"C-001","title":"用字母表示数量关系","theme_index":0,"summary":"理解字母表示数及代数式的意义；根据数量关系列式，并说明式中各部分含义","source_locator":"B05 §3.1，上册69—77页／PDF2—10","textbook":"B05","pdf_page":2,"indicator_ids":["T01I1"],"question_ids":["Q001","Q006","Q014","Q066"],"step_ids":["Q066P1"]},
 {"node_id":"C-002","title":"代入求值","theme_index":0,"summary":"将指定数值代入，负数代入注意括号，按运算顺序求值","source_locator":"B05 §3.2，上册79—82页／PDF12—15","textbook":"B05","pdf_page":12,"indicator_ids":["T01I1"],"question_ids":["Q002","Q007","Q013"],"step_ids":[]},
 {"node_id":"C-003","title":"项、系数与次数","theme_index":0,"summary":"理解单项式、多项式、整式，识别项、系数和次数，为同类项判断提供基础","source_locator":"B05 §4.1，上册89—94页／PDF22—27","textbook":"B05","pdf_page":22,"indicator_ids":["T01I2"],"question_ids":["Q003","Q008","Q017"],"step_ids":[]},
 {"node_id":"C-004","title":"识别与合并同类项","theme_index":0,"summary":"判断同类项；合并时系数相加，字母及其指数不变；能说明依据","source_locator":"B05 §4.2，上册95—98页／PDF28—31","textbook":"B05","pdf_page":28,"indicator_ids":["T01I2"],"question_ids":["Q003","Q004","Q006","Q008","Q009","Q011","Q012","Q014","Q015","Q017","Q018","Q055","Q056","Q057","Q058","Q059","Q061","Q062","Q063","Q066"],"step_ids":["Q055P2","Q056P2","Q057P2","Q058P2","Q059P2","Q061P2","Q062P2","Q063P2","Q066P2"]},
 {"node_id":"C-005","title":"去括号","theme_index":0,"summary":"依据分配律去括号，括号前为负号或负系数时逐项处理符号","source_locator":"B05 §4.2，上册98—100页／PDF31—33","textbook":"B05","pdf_page":31,"indicator_ids":["T01I2"],"question_ids":["Q005","Q006","Q009","Q010","Q015","Q016","Q018","Q021","Q022","Q025","Q055","Q056","Q057","Q058","Q059","Q061","Q062","Q064","Q065","Q066"],"step_ids":["Q055P1","Q056P1","Q057P1","Q058P1","Q059P2","Q061P1","Q062P1","Q064P1","Q065P2","Q066P2"]},
 {"node_id":"C-006","title":"整式加减","theme_index":0,"summary":"综合去括号与合并同类项完成整式加减；必要时先化简再求值","source_locator":"B05 §4.2，上册97—102页／PDF30—35","textbook":"B05","pdf_page":30,"indicator_ids":["T01I2"],"question_ids":["Q009","Q011","Q015","Q016","Q018"],"step_ids":[]},
 {"node_id":"C-007","title":"用整式解释规律","theme_index":0,"summary":"用一般式和化简结果解释数量规律或结论，说明整数等条件的作用","source_locator":"B05 上册99、103、105—106页／PDF32、36、38—39","textbook":"B05","pdf_page":32,"indicator_ids":["T01I3"],"question_ids":["Q011","Q018"],"step_ids":[]},
 {"node_id":"C-008","title":"方程与方程的解","theme_index":1,"summary":"理解方程、方程的解和一元一次方程；用代入判断是否为解","source_locator":"B06 §5.1，上册111—115页／PDF2—6","textbook":"B06","pdf_page":2,"indicator_ids":["T02I1"],"question_ids":["Q026"],"step_ids":[]},
 {"node_id":"C-009","title":"等式的基本性质","theme_index":1,"summary":"运用等式性质保持两边相等；说明移项和系数化为1的依据，除数不为0","source_locator":"B06 上册115—117页／PDF6—8","textbook":"B06","pdf_page":6,"indicator_ids":["T02I1"],"question_ids":["Q019","Q020","Q023","Q024","Q058","Q063"],"step_ids":["Q058P1","Q063P1"]},
 {"node_id":"C-010","title":"解一元一次方程","theme_index":1,"summary":"按方程特点选择去分母、去括号、移项、合并同类项、系数化为1等步骤，并检验","source_locator":"B06 §5.2，上册120—132页／PDF11—23","textbook":"B06","pdf_page":11,"indicator_ids":["T02I1"],"question_ids":["Q019","Q020","Q021","Q022","Q023","Q024","Q025","Q027","Q031","Q040","Q043","Q055","Q056","Q057","Q058","Q059","Q060","Q061","Q062","Q063","Q064","Q065","Q066"],"step_ids":["Q055P2","Q055P3","Q056P2","Q056P3","Q057P3","Q058P2","Q058P3","Q059P2","Q060P2","Q060P3","Q061P2","Q062P2","Q063P2","Q064P1","Q064P2","Q065P1","Q065P2","Q066P2"]},
 {"node_id":"C-011","title":"一元一次方程建模","theme_index":1,"summary":"设未知数，找等量关系，列一元一次方程，求解并结合情境检验","source_locator":"B06 §5.3，上册133—141页／PDF24—32","textbook":"B06","pdf_page":24,"indicator_ids":["T02I3"],"question_ids":["Q027"],"step_ids":[]},
 {"node_id":"C-012","title":"方程组的解","theme_index":1,"summary":"理解二元一次方程及方程组的解；一组数须同时满足各方程","source_locator":"B06 §10.1，下册88—90页／PDF41—43","textbook":"B06","pdf_page":41,"indicator_ids":["T02I2"],"question_ids":["Q028","Q031"],"step_ids":[]},
 {"node_id":"C-013","title":"代入消元","theme_index":1,"summary":"用一个未知数表示另一个未知数，代入另一方程消元，求解、回代并核验","source_locator":"B06 §10.2.1，下册91—95页／PDF44—48","textbook":"B06","pdf_page":44,"indicator_ids":["T02I2"],"question_ids":["Q030","Q031","Q032","Q036","Q059"],"step_ids":["Q059P1","Q059P3"]},
 {"node_id":"C-014","title":"加减消元","theme_index":1,"summary":"根据系数选择相加、相减或先倍乘后加减，实现消元，再求两未知数并核验","source_locator":"B06 §10.2.2，下册95—100页／PDF48—53","textbook":"B06","pdf_page":48,"indicator_ids":["T02I2"],"question_ids":["Q028","Q029","Q034","Q035","Q060"],"step_ids":["Q060P1","Q060P3"]},
 {"node_id":"C-015","title":"二元一次方程组建模","theme_index":1,"summary":"分析两个等量关系，列二元一次方程组，选择消元方法，解释并核验实际结果","source_locator":"B06 §10.3，下册101—106页／PDF54—59","textbook":"B06","pdf_page":54,"indicator_ids":["T02I3"],"question_ids":["Q033","Q034","Q036"],"step_ids":[]},
 {"node_id":"C-016","title":"不等式的解与解集","theme_index":2,"summary":"理解不等式、不等式的解和解集，区分一个满足条件的数与全部解","source_locator":"B02 §11.1.1，下册121—123页／PDF2—4","textbook":"B02","pdf_page":2,"indicator_ids":["T03I1"],"question_ids":["Q037","Q038","Q039","Q040"],"step_ids":[]},
 {"node_id":"C-017","title":"不等式的基本性质","theme_index":2,"summary":"运用不等式性质，同加减方向不变，同乘除正数方向不变，同乘除负数方向改变","source_locator":"B02 §11.1.2，下册123—129页／PDF4—10","textbook":"B02","pdf_page":4,"indicator_ids":["T03I1"],"question_ids":["Q038","Q041","Q042","Q043","Q061","Q062","Q063","Q064","Q065"],"step_ids":["Q061P3","Q062P3","Q063P3","Q064P2","Q065P1"]},
 {"node_id":"C-018","title":"解一元一次不等式","theme_index":2,"summary":"解数字系数的一元一次不等式；结合运算步骤说明不等号方向","source_locator":"B02 §11.2，下册131—132页／PDF12—13","textbook":"B02","pdf_page":12,"indicator_ids":["T03I1"],"question_ids":["Q037","Q038","Q039","Q040","Q041","Q042","Q043","Q046","Q049","Q052","Q053","Q054","Q061","Q062","Q063","Q064","Q065","Q066"],"step_ids":["Q061P2","Q061P3","Q062P2","Q062P3","Q063P1","Q063P2","Q063P3","Q064P1","Q064P2","Q065P1","Q065P2","Q066P2"]},
 {"node_id":"C-019","title":"用数轴表示解集","theme_index":2,"summary":"在数轴上表示解集，区分端点是否包含、延伸方向及区间公共部分","source_locator":"B02 下册122、126—128、138—140页／PDF3、7—9、19—21","textbook":"B02","pdf_page":3,"indicator_ids":["T03I1","T03I2"],"question_ids":["Q040","Q044","Q046","Q049"],"step_ids":[]},
 {"node_id":"C-020","title":"不等式组的公共解集","theme_index":2,"summary":"分别解不等式，再取公共解集，识别无解与端点情况；把复合不等式理解为同时满足两项条件","source_locator":"B02 §11.3，下册138—141页／PDF19—22","textbook":"B02","pdf_page":19,"indicator_ids":["T03I2"],"question_ids":["Q044","Q045","Q046","Q047","Q048","Q049","Q053","Q064","Q065"],"step_ids":["Q064P3","Q065P3"]},
 {"node_id":"C-021","title":"用不等式表示实际限制","theme_index":2,"summary":"把至少、至多、不超过等语言转成不等关系，求范围并考虑人数等现实限制","source_locator":"B02 下册133—141页／PDF14—22","textbook":"B02","pdf_page":14,"indicator_ids":["T03I3"],"question_ids":["Q050","Q051","Q052","Q054","Q066"],"step_ids":["Q066P1","Q066P3"]},
 {"node_id":"C-022","title":"有理数的加法","theme_index":3,"summary":"同号相加，绝对值相加，符号不变。异号相加，用较大的绝对值减去较小的，保留绝对值较大的数的符号。互为相反数的两数相加得 0。","source_locator":"B07 §2.1，上册25—30页／PDF2—7","textbook":"B07","pdf_page":2,"indicator_ids":["T00I1"],"question_ids":["Q060","Q069","Q070","Q071"],"step_ids":["Q060P1","Q060P2"]},
 {"node_id":"C-023","title":"有理数的减法","theme_index":3,"summary":"把减法改写为加法，同时把减数改成它的相反数。被减数保持不变。","source_locator":"B07 §2.1，上册30—32页／PDF7—9","textbook":"B07","pdf_page":7,"indicator_ids":["T00I1"],"question_ids":["Q013","Q057","Q060","Q067","Q068","Q070","Q071","Q076"],"step_ids":["Q057P3","Q060P3"]},
 {"node_id":"C-024","title":"加减混合运算","theme_index":3,"summary":"把各项写成带符号的加数，再用交换律、结合律配对。重排时符号要跟着数一起走。","source_locator":"B07 §2.1，上册32—34页／PDF9—11","textbook":"B07","pdf_page":9,"indicator_ids":["T00I1"],"question_ids":["Q071","Q076"],"step_ids":[]},
 {"node_id":"C-025","title":"乘法与分配律","theme_index":3,"summary":"两数相乘，同号得正，异号得负，再乘绝对值。任何数乘 0 得 0。分配律要求括号里的每一项都乘括号外的因数。","source_locator":"B07 §2.2，上册38—42页／PDF15—19","textbook":"B07","pdf_page":15,"indicator_ids":["T00I2"],"question_ids":["Q007","Q010","Q055","Q056","Q058","Q059","Q060","Q061","Q063","Q072","Q076"],"step_ids":["Q055P1","Q056P1","Q058P1","Q059P2","Q059P3","Q060P3","Q061P1","Q063P1"]},
 {"node_id":"C-026","title":"有理数的除法","theme_index":3,"summary":"除以一个不为 0 的数，等于乘这个数的倒数。两数相除，同号得正，异号得负，0 不能作除数。","source_locator":"B07 §2.2，上册43—45页／PDF20—22","textbook":"B07","pdf_page":20,"indicator_ids":["T00I2"],"question_ids":["Q041","Q043","Q055","Q056","Q058","Q060","Q061","Q062","Q063","Q064","Q065","Q066","Q073","Q074","Q076"],"step_ids":["Q055P3","Q056P3","Q058P3","Q060P2","Q061P3","Q062P3","Q063P3","Q064P2","Q065P1","Q066P2"]},
 {"node_id":"C-027","title":"有理数的乘方","theme_index":3,"summary":"乘方表示若干个相同因数的乘积。先识别底数，再看指数。负数代入有幂的式子时要加括号。","source_locator":"B07 §2.3，上册51—52页／PDF28—29","textbook":"B07","pdf_page":28,"indicator_ids":["T00I2"],"question_ids":["Q007","Q075"],"step_ids":[]},
 {"node_id":"C-028","title":"有理数混合运算","theme_index":3,"summary":"有括号先处理括号内的式子，再算乘方，然后乘除，最后加减。同一级运算从左到右依次进行。","source_locator":"B07 §2.3，上册53页／PDF30","textbook":"B07","pdf_page":30,"indicator_ids":["T00I2"],"question_ids":["Q007","Q076"],"step_ids":[]}
];
const edges=[
 {"edge_id":"GE-0001","source_node_id":"C-001","target_node_id":"C-011","relation_type":"prerequisite","rationale":"列一元一次方程建模需要先用字母表示数量关系。","review_status":"draft","question_ids":["Q027"]},
 {"edge_id":"GE-0002","source_node_id":"C-001","target_node_id":"C-015","relation_type":"prerequisite","rationale":"列二元一次方程组同样以字母表示未知量与数量关系为前提。","review_status":"draft","question_ids":["Q033","Q034"]},
 {"edge_id":"GE-0003","source_node_id":"C-001","target_node_id":"C-021","relation_type":"prerequisite","rationale":"用不等式表示实际限制需要先会用字母表示数量关系。","review_status":"draft","question_ids":["Q050","Q066"]},
 {"edge_id":"GE-0004","source_node_id":"C-003","target_node_id":"C-004","relation_type":"prerequisite","rationale":"识别项、系数与次数是判断同类项的前提。","review_status":"draft","question_ids":["Q003","Q017"]},
 {"edge_id":"GE-0005","source_node_id":"C-004","target_node_id":"C-006","relation_type":"prerequisite","rationale":"整式加减以合并同类项为核心步骤。","review_status":"draft","question_ids":["Q009","Q015"]},
 {"edge_id":"GE-0006","source_node_id":"C-005","target_node_id":"C-006","relation_type":"prerequisite","rationale":"整式加减同时依赖正确去括号。","review_status":"draft","question_ids":["Q009","Q016"]},
 {"edge_id":"GE-0007","source_node_id":"C-004","target_node_id":"C-010","relation_type":"prerequisite","rationale":"解一元一次方程需要合并同类项。","review_status":"draft","question_ids":["Q055","Q057"]},
 {"edge_id":"GE-0008","source_node_id":"C-005","target_node_id":"C-010","relation_type":"prerequisite","rationale":"解一元一次方程需要去括号。","review_status":"draft","question_ids":["Q055","Q058"]},
 {"edge_id":"GE-0009","source_node_id":"C-004","target_node_id":"C-018","relation_type":"prerequisite","rationale":"解一元一次不等式需要合并同类项。","review_status":"draft","question_ids":["Q062","Q066"]},
 {"edge_id":"GE-0010","source_node_id":"C-005","target_node_id":"C-018","relation_type":"prerequisite","rationale":"解一元一次不等式需要去括号。","review_status":"draft","question_ids":["Q061","Q064"]},
 {"edge_id":"GE-0011","source_node_id":"C-002","target_node_id":"C-008","relation_type":"prerequisite","rationale":"用代入判断方程的解，需要先会代入求值。","review_status":"draft","question_ids":["Q026"]},
 {"edge_id":"GE-0012","source_node_id":"C-002","target_node_id":"C-012","relation_type":"prerequisite","rationale":"检验方程组的解同样依赖代入求值。","review_status":"draft","question_ids":["Q028","Q031"]},
 {"edge_id":"GE-0013","source_node_id":"C-010","target_node_id":"C-013","relation_type":"prerequisite","rationale":"代入消元最终要解一元一次方程。","review_status":"draft","question_ids":["Q031","Q059"]},
 {"edge_id":"GE-0014","source_node_id":"C-010","target_node_id":"C-014","relation_type":"prerequisite","rationale":"加减消元后仍需解一元一次方程。","review_status":"draft","question_ids":["Q060"]},
 {"edge_id":"GE-0015","source_node_id":"C-018","target_node_id":"C-020","relation_type":"prerequisite","rationale":"不等式组需要先会解单个一元一次不等式。","review_status":"draft","question_ids":["Q064","Q065"]},
 {"edge_id":"GE-0016","source_node_id":"C-019","target_node_id":"C-020","relation_type":"prerequisite","rationale":"取公共解集需要在数轴上表示并比较解集。","review_status":"draft","question_ids":["Q044","Q049"]},
 {"edge_id":"GE-0017","source_node_id":"C-009","target_node_id":"C-017","relation_type":"confusable_with","rationale":"等式性质与不等式性质在“同乘或同除负数”时结论不同，容易混用。","review_status":"draft","question_ids":["Q055","Q061"]},
 {"edge_id":"GE-0018","source_node_id":"C-013","target_node_id":"C-014","relation_type":"related_to","rationale":"代入消元与加减消元是同一目标下的两种方法，可互相替代与对照。","review_status":"draft","question_ids":["Q059","Q060"]},
 {"edge_id":"GE-0019","source_node_id":"C-022","target_node_id":"C-023","relation_type":"prerequisite","rationale":"把减法转为加上相反数后，需要会算异号两数的和。","review_status":"draft","question_ids":["Q067","Q068"]},
 {"edge_id":"GE-0020","source_node_id":"C-023","target_node_id":"C-024","relation_type":"prerequisite","rationale":"先改写连减中的每个减号，再重排带符号的加数。","review_status":"draft","question_ids":["Q071"]},
 {"edge_id":"GE-0021","source_node_id":"C-025","target_node_id":"C-026","relation_type":"prerequisite","rationale":"除以非零数可转化为乘它的倒数。","review_status":"draft","question_ids":["Q073","Q074"]},
 {"edge_id":"GE-0022","source_node_id":"C-025","target_node_id":"C-027","relation_type":"prerequisite","rationale":"按乘方的意义展开后，要连续计算相同因数的乘积。","review_status":"draft","question_ids":["Q075"]},
 {"edge_id":"GE-0023","source_node_id":"C-024","target_node_id":"C-028","relation_type":"prerequisite","rationale":"乘除结果代回后，还要处理减去负数与加上负数。","review_status":"draft","question_ids":["Q076"]},
 {"edge_id":"GE-0024","source_node_id":"C-025","target_node_id":"C-028","relation_type":"prerequisite","rationale":"先确定 5×(−2) 的符号，保留乘积前的减号。","review_status":"draft","question_ids":["Q076"]},
 {"edge_id":"GE-0025","source_node_id":"C-026","target_node_id":"C-028","relation_type":"prerequisite","rationale":"先算 (−12)÷4，得到带负号的加数。","review_status":"draft","question_ids":["Q076"]},
 {"edge_id":"GE-0026","source_node_id":"C-027","target_node_id":"C-028","relation_type":"prerequisite","rationale":"含乘方的混合式先求幂，再与其他项合并。","review_status":"draft","question_ids":["Q007"]},
 {"edge_id":"GE-0027","source_node_id":"C-023","target_node_id":"C-002","relation_type":"prerequisite","rationale":"b=−1 时，2a−b 需正确处理减去负数。","review_status":"draft","question_ids":["Q013"]},
 {"edge_id":"GE-0028","source_node_id":"C-027","target_node_id":"C-002","relation_type":"prerequisite","rationale":"代入 x=−2 时，要将整个负数作为 x² 的底数。","review_status":"draft","question_ids":["Q007"]},
 {"edge_id":"GE-0029","source_node_id":"C-028","target_node_id":"C-002","relation_type":"prerequisite","rationale":"代入后的求值要按乘方、乘法、加法的顺序进行。","review_status":"draft","question_ids":["Q007"]},
 {"edge_id":"GE-0030","source_node_id":"C-022","target_node_id":"C-004","relation_type":"prerequisite","rationale":"合并同类项要把带符号的系数相加。","review_status":"draft","question_ids":["Q012","Q017"]},
 {"edge_id":"GE-0031","source_node_id":"C-023","target_node_id":"C-005","relation_type":"prerequisite","rationale":"括号前为减号，减去括号中的负项相当于加上正项。","review_status":"draft","question_ids":["Q016","Q057"]},
 {"edge_id":"GE-0032","source_node_id":"C-025","target_node_id":"C-005","relation_type":"prerequisite","rationale":"负因数分配到各项时，乘法符号法则决定每一项的符号。","review_status":"draft","question_ids":["Q010","Q055"]},
 {"edge_id":"GE-0033","source_node_id":"C-006","target_node_id":"C-007","relation_type":"prerequisite","rationale":"化简得到 3n 或常数 −9 后，才能据此解释整除性或不变性。","review_status":"draft","question_ids":["Q011","Q018"]},
 {"edge_id":"GE-0034","source_node_id":"C-009","target_node_id":"C-010","relation_type":"prerequisite","rationale":"去分母和系数化为 1 都要保持等式两边相等。","review_status":"draft","question_ids":["Q024","Q058"]},
 {"edge_id":"GE-0035","source_node_id":"C-026","target_node_id":"C-010","relation_type":"prerequisite","rationale":"系数为负时，要用有理数除法求未知数的值。","review_status":"draft","question_ids":["Q055","Q056","Q058"]},
 {"edge_id":"GE-0036","source_node_id":"C-022","target_node_id":"C-014","relation_type":"prerequisite","rationale":"加减消元时需计算 14+(−7)，合并两式的常数项。","review_status":"draft","question_ids":["Q060"]},
 {"edge_id":"GE-0037","source_node_id":"C-010","target_node_id":"C-011","relation_type":"prerequisite","rationale":"从题意建立方程后，还需求解并检验所得的数。","review_status":"draft","question_ids":["Q027"]},
 {"edge_id":"GE-0038","source_node_id":"C-013","target_node_id":"C-015","relation_type":"prerequisite","rationale":"建模后可以通过代入消元求两个未知量。","review_status":"draft","question_ids":["Q034","Q036"]},
 {"edge_id":"GE-0039","source_node_id":"C-014","target_node_id":"C-015","relation_type":"prerequisite","rationale":"票价问题也能用加减消元求解，两种消元法任选其一。","review_status":"draft","question_ids":["Q034"]},
 {"edge_id":"GE-0040","source_node_id":"C-016","target_node_id":"C-019","relation_type":"prerequisite","rationale":"要根据解集是否包含边界值决定端点画实心还是空心。","review_status":"draft","question_ids":["Q040","Q044"]},
 {"edge_id":"GE-0041","source_node_id":"C-017","target_node_id":"C-018","relation_type":"prerequisite","rationale":"不等式两边同除负数时，要改变不等号方向。","review_status":"draft","question_ids":["Q041","Q061"]},
 {"edge_id":"GE-0042","source_node_id":"C-026","target_node_id":"C-018","relation_type":"prerequisite","rationale":"负系数化为 1 时先正确算出商，再根据不等式性质判断方向。","review_status":"draft","question_ids":["Q041","Q061","Q063"]},
 {"edge_id":"GE-0043","source_node_id":"C-018","target_node_id":"C-021","relation_type":"prerequisite","rationale":"列式后要先解出范围，才能按人数或件数的整数限制解释结果。","review_status":"draft","question_ids":["Q052","Q066"]}
];
const steps=[
 {"step_id":"Q055P1","question_id":"Q055","node_ids":["C-005","C-025"],"step_indicators":["T01I2","T00I2"],"depends_on":[]},
 {"step_id":"Q055P2","question_id":"Q055","node_ids":["C-010","C-004"],"step_indicators":["T02I1","T01I2"],"depends_on":["Q055P1"]},
 {"step_id":"Q055P3","question_id":"Q055","node_ids":["C-010","C-026"],"step_indicators":["T02I1","T00I2"],"depends_on":["Q055P2"]},
 {"step_id":"Q056P1","question_id":"Q056","node_ids":["C-005","C-025"],"step_indicators":["T01I2","T00I2"],"depends_on":[]},
 {"step_id":"Q056P2","question_id":"Q056","node_ids":["C-010","C-004"],"step_indicators":["T02I1","T01I2"],"depends_on":["Q056P1"]},
 {"step_id":"Q056P3","question_id":"Q056","node_ids":["C-010","C-026"],"step_indicators":["T02I1","T00I2"],"depends_on":["Q056P2"]},
 {"step_id":"Q057P1","question_id":"Q057","node_ids":["C-005"],"step_indicators":["T01I2"],"depends_on":[]},
 {"step_id":"Q057P2","question_id":"Q057","node_ids":["C-004"],"step_indicators":["T01I2"],"depends_on":["Q057P1"]},
 {"step_id":"Q057P3","question_id":"Q057","node_ids":["C-010","C-023"],"step_indicators":["T02I1","T00I1"],"depends_on":["Q057P2"]},
 {"step_id":"Q058P1","question_id":"Q058","node_ids":["C-009","C-005","C-025"],"step_indicators":["T02I1","T01I2","T00I2"],"depends_on":[]},
 {"step_id":"Q058P2","question_id":"Q058","node_ids":["C-010","C-004"],"step_indicators":["T02I1","T01I2"],"depends_on":["Q058P1"]},
 {"step_id":"Q058P3","question_id":"Q058","node_ids":["C-010","C-026"],"step_indicators":["T02I1","T00I2"],"depends_on":["Q058P2"]},
 {"step_id":"Q059P1","question_id":"Q059","node_ids":["C-013"],"step_indicators":["T02I2"],"depends_on":[]},
 {"step_id":"Q059P2","question_id":"Q059","node_ids":["C-010","C-005","C-004","C-025"],"step_indicators":["T02I1","T01I2","T00I2"],"depends_on":["Q059P1"]},
 {"step_id":"Q059P3","question_id":"Q059","node_ids":["C-013","C-025"],"step_indicators":["T02I2","T00I2"],"depends_on":["Q059P2"]},
 {"step_id":"Q060P1","question_id":"Q060","node_ids":["C-014","C-022"],"step_indicators":["T02I2","T00I1"],"depends_on":[]},
 {"step_id":"Q060P2","question_id":"Q060","node_ids":["C-010","C-022","C-026"],"step_indicators":["T02I1","T00I1","T00I2"],"depends_on":["Q060P1"]},
 {"step_id":"Q060P3","question_id":"Q060","node_ids":["C-014","C-010","C-023","C-025"],"step_indicators":["T02I2","T02I1","T00I1","T00I2"],"depends_on":["Q060P2"]},
 {"step_id":"Q061P1","question_id":"Q061","node_ids":["C-005","C-025"],"step_indicators":["T01I2","T00I2"],"depends_on":[]},
 {"step_id":"Q061P2","question_id":"Q061","node_ids":["C-018","C-010","C-004"],"step_indicators":["T03I1","T02I1","T01I2"],"depends_on":["Q061P1"]},
 {"step_id":"Q061P3","question_id":"Q061","node_ids":["C-017","C-018","C-026"],"step_indicators":["T03I1","T00I2"],"depends_on":["Q061P2"]},
 {"step_id":"Q062P1","question_id":"Q062","node_ids":["C-005"],"step_indicators":["T01I2"],"depends_on":[]},
 {"step_id":"Q062P2","question_id":"Q062","node_ids":["C-018","C-004","C-010"],"step_indicators":["T03I1","T01I2","T02I1"],"depends_on":["Q062P1"]},
 {"step_id":"Q062P3","question_id":"Q062","node_ids":["C-017","C-018","C-026"],"step_indicators":["T03I1","T00I2"],"depends_on":["Q062P2"]},
 {"step_id":"Q063P1","question_id":"Q063","node_ids":["C-018","C-009","C-025"],"step_indicators":["T03I1","T02I1","T00I2"],"depends_on":[]},
 {"step_id":"Q063P2","question_id":"Q063","node_ids":["C-018","C-010","C-004"],"step_indicators":["T03I1","T02I1","T01I2"],"depends_on":["Q063P1"]},
 {"step_id":"Q063P3","question_id":"Q063","node_ids":["C-017","C-018","C-026"],"step_indicators":["T03I1","T00I2"],"depends_on":["Q063P2"]},
 {"step_id":"Q064P1","question_id":"Q064","node_ids":["C-018","C-005","C-010"],"step_indicators":["T03I1","T01I2","T02I1"],"depends_on":[]},
 {"step_id":"Q064P2","question_id":"Q064","node_ids":["C-018","C-017","C-026","C-010"],"step_indicators":["T03I1","T00I2","T02I1"],"depends_on":[]},
 {"step_id":"Q064P3","question_id":"Q064","node_ids":["C-020"],"step_indicators":["T03I2"],"depends_on":["Q064P1","Q064P2"]},
 {"step_id":"Q065P1","question_id":"Q065","node_ids":["C-018","C-017","C-026","C-010"],"step_indicators":["T03I1","T00I2","T02I1"],"depends_on":[]},
 {"step_id":"Q065P2","question_id":"Q065","node_ids":["C-018","C-005","C-010"],"step_indicators":["T03I1","T01I2","T02I1"],"depends_on":[]},
 {"step_id":"Q065P3","question_id":"Q065","node_ids":["C-020"],"step_indicators":["T03I2"],"depends_on":["Q065P1","Q065P2"]},
 {"step_id":"Q066P1","question_id":"Q066","node_ids":["C-021","C-001"],"step_indicators":["T03I3","T01I1"],"depends_on":[]},
 {"step_id":"Q066P2","question_id":"Q066","node_ids":["C-018","C-005","C-004","C-010","C-026"],"step_indicators":["T03I1","T01I2","T02I1","T00I2"],"depends_on":["Q066P1"]},
 {"step_id":"Q066P3","question_id":"Q066","node_ids":["C-021"],"step_indicators":["T03I3"],"depends_on":["Q066P2"]}
];
const stories={
  "C-022": {
    "title": "有理数的加法",
    "question": "从 −12 出发，向右走 3 格，会停在哪里？",
    "idea": "同号相加，绝对值相加，符号不变。异号相加，用较大的绝对值减去较小的，保留绝对值较大的数的符号。互为相反数的两数相加得 0。",
    "example": "−12 + 3 = −9",
    "life": "从地下 12 层上升 3 层，还在地下 9 层。",
    "walk": [
      [
        "−12 + 3",
        "两数异号。"
      ],
      [
        "12 − 3 = 9",
        "比较绝对值，算出相差的距离。"
      ],
      [
        "−12 + 3 = −9",
        "12 较大，保留 −12 的负号。"
      ]
    ],
    "next": [
      [
        "C-023"
      ],
      [
        "C-024"
      ],
      [
        "C-004"
      ]
    ]
  },
  "C-023": {
    "title": "有理数的减法",
    "question": "减去一个负数，数会怎样变化？",
    "idea": "把减法改写为加法，同时把减数改成它的相反数。被减数保持不变。",
    "example": "−5 + 3 = −2",
    "life": "气温从 −3 ℃ 降到 −5 ℃，变化量是 −2 ℃。",
    "walk": [
      [
        "(−5) − (−3)",
        "先找减数 −3。"
      ],
      [
        "(−5) + 3",
        "减数的相反数是 3。"
      ],
      [
        "−5 + 3 = −2",
        "从 −5 向右走 3 格。"
      ]
    ],
    "next": [
      [
        "C-022"
      ],
      [
        "C-024"
      ],
      [
        "C-005"
      ]
    ]
  },
  "C-024": {
    "title": "加减混合运算",
    "question": "一串加减法，怎样重排才不会丢掉符号？",
    "idea": "把各项写成带符号的加数，再用交换律、结合律配对。重排时符号要跟着数一起走。",
    "example": "7 + (−7) = 0",
    "life": "收支记账时，先分别汇总收入和支出，再求净变化。",
    "walk": [
      [
        "(−3) + 5 − (−2) − 4",
        "先把减法统一成加法。"
      ],
      [
        "−3 + 5 + 2 + (−4)",
        "把正数和负数分别相加。"
      ],
      [
        "7 + (−7) = 0",
        "两组和互为相反数。"
      ]
    ],
    "next": [
      [
        "C-022"
      ],
      [
        "C-023"
      ],
      [
        "C-004"
      ],
      [
        "C-028"
      ]
    ]
  },
  "C-025": {
    "title": "乘法与分配律",
    "question": "负号在括号外，里面的每一项会怎样变化？",
    "idea": "两数相乘，同号得正，异号得负，再乘绝对值。任何数乘 0 得 0。分配律要求括号里的每一项都乘括号外的因数。",
    "example": "−4a + 6",
    "life": "每周减少 3 元开销，持续 2 周，开销合计变化 −6 元。",
    "walk": [
      [
        "−2(2a − 3)",
        "把括号里的两项看成 2a 和 −3。"
      ],
      [
        "(−2) × 2a + (−2) × (−3)",
        "两个乘积分别判断符号。"
      ],
      [
        "−4a + 6",
        "第二项是两个负数相乘，结果为正。"
      ]
    ],
    "next": [
      [
        "C-005"
      ],
      [
        "C-026"
      ],
      [
        "C-027"
      ],
      [
        "C-028"
      ]
    ]
  },
  "C-026": {
    "title": "有理数的除法",
    "question": "为什么 −12 除以 −3 等于正数？",
    "idea": "除以一个不为 0 的数，等于乘这个数的倒数。两数相除，同号得正，异号得负，0 不能作除数。",
    "example": "+ (12 ÷ 3) = 4",
    "life": "总变化量是 −12，每次变化 −3，共变化了 4 次。",
    "walk": [
      [
        "(−12) ÷ (−3)",
        "先确认除数非零。"
      ],
      [
        "(−12) × (−1/3)",
        "改乘倒数，两个负数相乘。"
      ],
      [
        "+ (12 ÷ 3) = 4",
        "验算 4 × (−3) = −12。"
      ]
    ],
    "next": [
      [
        "C-025"
      ],
      [
        "C-010"
      ],
      [
        "C-017"
      ],
      [
        "C-018"
      ]
    ]
  },
  "C-027": {
    "title": "有理数的乘方",
    "question": "(−2)² 和 −2² 的底数相同吗？",
    "idea": "乘方表示若干个相同因数的乘积。先识别底数，再看指数。负数代入有幂的式子时要加括号。",
    "example": "4 × (−2) = −8",
    "life": "正方形边长为 3 厘米时，面积为 3² 平方厘米。",
    "walk": [
      [
        "(−2)³",
        "底数是 −2，指数是 3。"
      ],
      [
        "(−2) × (−2) × (−2)",
        "前两个因数相乘得 4。"
      ],
      [
        "4 × (−2) = −8",
        "对照 (−2)² = 4，−2² = −4。"
      ]
    ],
    "next": [
      [
        "C-025"
      ],
      [
        "C-028"
      ],
      [
        "C-002"
      ]
    ]
  },
  "C-028": {
    "title": "有理数混合运算",
    "question": "遇到加减和乘除交错，先算哪一部分？",
    "idea": "有括号先处理括号内的式子，再算乘方，然后乘除，最后加减。同一级运算从左到右依次进行。",
    "example": "3 + 10 − 3 = 10",
    "life": "结算多笔订单时，先算各笔单价与数量的乘积，再汇总并扣减优惠。",
    "walk": [
      [
        "3 − 5 × (−2) + (−12) ÷ 4",
        "先找乘除两部分。"
      ],
      [
        "3 − (−10) + (−3)",
        "保留第一个减号，把负数结果括起来。"
      ],
      [
        "3 + 10 − 3 = 10",
        "减去负数转为加上正数。"
      ]
    ],
    "next": [
      [
        "C-024"
      ],
      [
        "C-025"
      ],
      [
        "C-026"
      ],
      [
        "C-027"
      ],
      [
        "C-002"
      ]
    ]
  }
};
const ids=new Set(nodes.flatMap(n=>n.question_ids));

// The caller supplies just the question text available to the current account.
export function finalsCourse(available={}){
 const questions=Object.fromEntries(Object.entries(available).filter(([id])=>ids.has(id)));
 return {curriculum_graph:{nodes,edges,steps},questions,stories};
}
