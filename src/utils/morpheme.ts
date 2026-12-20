export interface MorphemePart {
  part: string;
  kind: 'prefix' | 'root' | 'suffix';
  meaning: string;
}

const PREFIXES: [string, string][] = [
  ['counter', '反对、相对'],
  ['under', '在……之下、不足'],
  ['inter', '在……之间、相互'],
  ['super', '超级、在……上方'],
  ['trans', '跨越、转变'],
  ['multi', '多、多个'],
  ['micro', '微小'],
  ['macro', '宏观、大'],
  ['hyper', '过度、超'],
  ['extra', '超出、额外'],
  ['infra', '下面、基础'],
  ['intra', '内部'],
  ['over', '过度、在……上方'],
  ['anti', '反对、抗'],
  ['auto', '自动、自身'],
  ['semi', '半'],
  ['poly', '多'],
  ['mono', '单一'],
  ['post', '在……之后'],
  ['fore', '在……之前、预测'],
  ['non', '不、非'],
  ['dis', '否定、分开、取消'],
  ['mis', '错误、坏'],
  ['sub', '在下面、次级'],
  ['pre', '预先、在……之前'],
  ['pro', '向前、支持'],
  ['con', '共同、完全'],
  ['com', '共同、完全'],
  ['col', '共同'],
  ['cor', '共同'],
  ['sym', '共同、同步'],
  ['syn', '共同、综合'],
  ['bio', '生命、生物'],
  ['geo', '地球、地理'],
  ['eco', '生态、环境'],
  ['tele', '远距离'],
  ['uni', '一、统一'],
  ['tri', '三'],
  ['dec', '十、减少'],
  ['out', '超出、外部'],
  ['re', '再、重新、回'],
  ['de', '去除、向下、使……'],
  ['un', '不、否定'],
  ['im', '不、向内'],
  ['in', '不、在……内'],
  ['ir', '不（r 前）'],
  ['il', '不（l 前）'],
  ['ex', '向外、前任'],
  ['en', '使成为、进入'],
  ['em', '使成为'],
  ['co', '共同、合作'],
  ['ab', '脱离、相反'],
  ['ad', '朝向、加强'],
  ['bi', '二、双'],
  ['mal', '坏、不良'],
];

const SUFFIXES: [string, string][] = [
  ['isation', 'n. ……化（行为/过程）'],
  ['ization', 'n. ……化（行为/过程）'],
  ['ology', 'n. ……学'],
  ['ation', 'n. 动作、状态、结果'],
  ['ition', 'n. 动作、状态'],
  ['ment', 'n. 行为、结果、机构'],
  ['ness', 'n. ……性、状态'],
  ['ship', 'n. 身份、关系、技能'],
  ['hood', 'n. 时期、状态'],
  ['able', 'adj. 能够……的'],
  ['ible', 'adj. 可被……的'],
  ['ious', 'adj. 充满……的'],
  ['eous', 'adj. ……的'],
  ['less', 'adj. 没有……的'],
  ['ward', 'adv./adj. 朝……方向'],
  ['wise', 'adv. 方式、方面'],
  ['like', 'adj. 像……一样的'],
  ['graphy', 'n. ……记录/绘图/学'],
  ['metry', 'n. ……测量学'],
  ['scope', 'n. 观测仪器'],
  ['phobia', 'n. 恐惧症'],
  ['tion', 'n. 行为、状态'],
  ['sion', 'n. 行为、状态'],
  ['ance', 'n. 性质、状态'],
  ['ence', 'n. 性质、状态'],
  ['ancy', 'n. 性质、状态'],
  ['ency', 'n. 性质、状态'],
  ['logy', 'n. ……学说'],
  ['cide', 'n. 杀……'],
  ['cracy', 'n. ……统治/制度'],
  ['ize', 'v. 使……化'],
  ['ise', 'v. 使……化（英）'],
  ['ify', 'v. 使变得……'],
  ['ate', 'v./adj. 使…… / 具有……的'],
  ['ous', 'adj. 充满……的'],
  ['ive', 'adj. 具有……倾向的'],
  ['ful', 'adj. 充满……的'],
  ['ish', 'adj. 略带……的'],
  ['ary', 'adj./n. 与……有关的'],
  ['ory', 'adj./n. ……的/场所'],
  ['ist', 'n. 从事……的人、主义者'],
  ['ism', 'n. 主义、学说、现象'],
  ['ity', 'n. ……性、程度'],
  ['ant', 'n./adj. ……的人/物；……的'],
  ['ent', 'n./adj. ……的人/物；……的'],
  ['age', 'n. 集合、状态、费用'],
  ['ure', 'n. 行为、结果'],
  ['ing', 'adj./n. 正在……的 / 行为'],
  ['al', 'adj./n. ……的'],
  ['ic', 'adj. ……的、……学的'],
  ['ly', 'adv. ……地'],
  ['er', 'n. 做……的人或物'],
  ['or', 'n. 做……的人或物'],
  ['ty', 'n. ……性'],
];

const ROOTS: [string, string][] = [
  ['struct', '建造、结构'],
  ['spect', '看、观察'],
  ['spic', '看'],
  ['scrib', '写'],
  ['script', '写、文稿'],
  ['press', '压、挤压'],
  ['port', '运送、携带'],
  ['form', '形状、形成'],
  ['dict', '说、断言'],
  ['duct', '引导、传导'],
  ['duc', '引导'],
  ['fac', '做、制造'],
  ['fact', '做、事实'],
  ['fect', '做、影响'],
  ['fic', '做'],
  ['mit', '送、发送'],
  ['miss', '送、发射'],
  ['pos', '放置、位置'],
  ['pon', '放置'],
  ['vis', '看、视觉'],
  ['vid', '看'],
  ['aud', '听、声音'],
  ['chron', '时间'],
  ['hydr', '水'],
  ['therm', '热、温度'],
  ['agri', '农业、土地'],
  ['terr', '土地、地球'],
  ['urb', '城市'],
  ['dem', '人民、大众'],
  ['cred', '相信、信用'],
  ['bene', '好、有益'],
  ['equ', '相等、平衡'],
  ['magn', '大、宏大'],
  ['nov', '新'],
  ['path', '感受、疾病'],
  ['phil', '爱、偏好'],
  ['psych', '心理、精神'],
  ['rupt', '断裂、破坏'],
  ['tract', '拉、拖、吸引'],
  ['vers', '转、改变'],
  ['vert', '转、改变'],
  ['voc', '声音、呼叫'],
  ['volv', '卷、旋转'],
  ['grad', '步、等级'],
  ['gress', '走、前进'],
  ['ject', '投、抛、射'],
  ['loc', '地方、位置'],
  ['mob', '移动'],
  ['mot', '运动、推动'],
  ['nat', '出生、自然'],
  ['norm', '规范、标准'],
  ['ped', '脚、儿童'],
  ['pend', '悬挂、花费'],
  ['sens', '感觉'],
  ['sent', '感觉、情绪'],
  ['sign', '标记、符号'],
  ['simil', '相似'],
  ['sol', '单独、太阳'],
  ['stat', '站立、状态'],
  ['tend', '伸展、倾向'],
  ['tens', '拉紧、张力'],
  ['vac', '空'],
  ['val', '价值、强壮'],
  ['viv', '生命、活'],
  ['vit', '生命、重要'],
  ['gen', '产生、起源'],
  ['graph', '写、画、图表'],
  ['gram', '写、文字'],
  ['phon', '声音'],
  ['photo', '光'],
  ['poli', '城市、政治'],
  ['popul', '人民、人口'],
  ['publ', '大众、公共'],
  ['regul', '规则'],
  ['rect', '正、直'],
  ['serv', '服务、保存'],
  ['soci', '社会、同伴'],
  ['spir', '呼吸、精神'],
  ['sustain', '维持、支撑'],
  ['techn', '技艺、技术'],
  ['temp', '时间'],
  ['termin', '界限、结束'],
  ['test', '见证、测试'],
  ['text', '编织、文本'],
  ['turb', '扰乱'],
  ['var', '变化'],
  ['ven', '来'],
  ['vent', '来'],
  ['ver', '真实'],
  ['ced', '走、让步'],
  ['ceed', '走'],
  ['cess', '走、进程'],
  ['cept', '抓、拿、接受'],
  ['cap', '抓、头'],
  ['cip', '拿、开始'],
  ['clud', '关闭'],
  ['clus', '关闭'],
  ['corp', '身体、团体'],
  ['cult', '耕种、培养'],
  ['cur', '跑、关心'],
  ['cycl', '圆环、周期'],
  ['equi', '平衡、等同'],
  ['fin', '结束、界限'],
  ['flu', '流动'],
  ['fort', '强壮'],
  ['frag', '碎、脆'],
  ['fund', '基础'],
  ['leg', '法律、读'],
  ['liber', '自由'],
  ['lingu', '语言'],
  ['log', '说、逻辑'],
  ['lumin', '光、照明'],
  ['man', '手'],
  ['mar', '海'],
  ['med', '中间、医疗'],
  ['mem', '记忆'],
  ['migr', '迁移'],
  ['min', '小、少'],
  ['morph', '形态'],
  ['mut', '改变'],
  ['nav', '船、航行'],
  ['not', '注意、标记'],
  ['nounc', '宣告'],
  ['numer', '数字'],
  ['nutr', '营养'],
  ['oper', '工作、操作'],
  ['opt', '选择、最佳'],
  ['ord', '顺序'],
  ['ori', '起源、升起'],
  ['part', '部分'],
  ['pel', '推动'],
  ['puls', '推动'],
  ['plex', '重叠、编织'],
  ['plic', '折叠'],
  ['prim', '第一、首要'],
  ['priv', '私人'],
  ['prob', '测试、证明'],
  ['quer', '询问'],
  ['quest', '寻找、问'],
  ['radi', '辐射、光线'],
  ['rupt', '破'],
  ['sal', '健康、盐'],
  ['san', '健康'],
  ['sat', '满足'],
  ['sci', '知道、科学'],
  ['sec', '切割'],
  ['sect', '切割'],
  ['sequ', '跟随'],
  ['sert', '加入'],
  ['sid', '坐、定居'],
  ['sist', '站立'],
  ['son', '声音'],
  ['spec', '看'],
  ['spher', '球体、圈'],
  ['stitut', '建立'],
  ['sum', '拿、总计'],
  ['surv', '存活、超越'],
  ['tact', '接触'],
  ['tag', '接触'],
  ['tain', '保持'],
  ['ten', '保持'],
  ['tin', '保持'],
  ['tox', '毒'],
  ['trans', '跨'],
  ['vis', '视'],
];

/**
 * Splits an English IELTS word into recognizable prefix / root / suffix parts
 * with Chinese meanings to help learners decode unfamiliar words on the spot.
 */
export function analyzeMorphemes(rawWord: string): MorphemePart[] {
  const word = rawWord.toLowerCase().replace(/[^a-z]/g, '');
  if (word.length < 4) return [];

  const parts: MorphemePart[] = [];
  let stem = word;

  // 1. Match longest prefix (leaving >= 3 chars for root/suffix)
  for (const [pref, meaning] of PREFIXES) {
    if (stem.startsWith(pref) && stem.length - pref.length >= 3) {
      parts.push({ part: `${pref}-`, kind: 'prefix', meaning });
      stem = stem.slice(pref.length);
      break;
    }
  }

  // 2. Match longest suffix (leaving >= 2 chars before suffix)
  let matchedSuffix: MorphemePart | null = null;
  for (const [suf, meaning] of SUFFIXES) {
    if (stem.endsWith(suf) && stem.length - suf.length >= 2) {
      matchedSuffix = { part: `-${suf}`, kind: 'suffix', meaning };
      stem = stem.slice(0, stem.length - suf.length);
      break;
    }
  }

  // 3. Match core root inside remaining stem (or original word if stem was short)
  const searchPool = stem.length >= 3 ? stem : word;
  for (const [root, meaning] of ROOTS) {
    if (searchPool.includes(root) && root.length >= 3) {
      // Avoid duplicating if prefix/suffix already contains the exact same token
      const dup = parts.some((p) => p.part.replace(/-/g, '') === root) ||
        matchedSuffix?.part.replace(/-/g, '') === root;
      if (!dup) {
        parts.push({ part: root, kind: 'root', meaning });
        break;
      }
    }
  }

  if (matchedSuffix) {
    parts.push(matchedSuffix);
  }

  // Only return if we found at least one meaningful root, or both prefix + suffix
  const hasRoot = parts.some((p) => p.kind === 'root');
  if (parts.length === 0) return [];
  if (!hasRoot && parts.length < 2 && parts[0].kind === 'suffix') return parts;
  return parts;
}
