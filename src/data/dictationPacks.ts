export interface DictationEntry {
  id: string;
  word: string;
  cn: string;
  pos?: string;
  tip?: string;
}

export interface DictationPack {
  id: string;
  title: string;
  subtitle: string;
  category:
    | '高频易错'
    | '时间星期'
    | '学术校园'
    | '生活场景'
    | '自然环境'
    | '商业职场'
    | '健康医疗'
    | '人文艺术'
    | '科研方法'
    | '地址交通';
  color: string;
  entries: DictationEntry[];
}

// Inspired by iDictation's core IELTS Listening spelling-drill workflow:
// Original curated high-frequency IELTS Listening Part 1-4 answer words
export const DICTATION_PACKS: DictationPack[] = [
  {
    id: 'dict-days-months',
    title: '星期月份与时间',
    subtitle: 'Part 1 必考零失误拼写',
    category: '时间星期',
    color: '#58CC02',
    entries: [
      { id: 'd1', word: 'Wednesday', cn: '星期三', tip: '注意中间不发音的 d' },
      { id: 'd2', word: 'Thursday', cn: '星期四', tip: '区别于 Tuesday' },
      { id: 'd3', word: 'February', cn: '二月', tip: '不要漏掉第一个 r' },
      { id: 'd4', word: 'August', cn: '八月', tip: '首字母大写' },
      { id: 'd5', word: 'September', cn: '九月' },
      { id: 'd6', word: 'November', cn: '十一月' },
      { id: 'd7', word: 'fortnight', cn: '两周（14天）', tip: '英式雅思超高频词' },
      { id: 'd8', word: 'annually', cn: '每年一次', tip: '双写 n 和 l' },
      { id: 'd9', word: 'midnight', cn: '午夜' },
      { id: 'd10', word: 'schedule', cn: '日程表', tip: '英美发音不同，拼写相同' },
    ],
  },
  {
    id: 'dict-spelling-traps',
    title: '高频易错拼写 Top 12',
    subtitle: '听懂却最容易拼错的词',
    category: '高频易错',
    color: '#FF4B4B',
    entries: [
      { id: 't1', word: 'accommodation', cn: '住宿', tip: '双写 c，双写 m！' },
      { id: 't2', word: 'questionnaire', cn: '调查问卷', tip: '双写 n，结尾 aire' },
      { id: 't3', word: 'environment', cn: '环境', tip: '千万别漏中间的 n' },
      { id: 't4', word: 'government', cn: '政府', tip: 'rn 别漏 n' },
      { id: 't5', word: 'library', cn: '图书馆', tip: '注意第一个 r' },
      { id: 't6', word: 'necessary', cn: '必要的', tip: '一个 c 两个 s' },
      { id: 't7', word: 'guarantee', cn: '保证、保修', tip: 'ua + 双写 e' },
      { id: 't8', word: 'laboratory', cn: '实验室', tip: 'lab-o-ra-to-ry' },
      { id: 't9', word: 'maintenance', cn: '维护、保养', tip: '不是 maintainance，是 ten！' },
      { id: 't10', word: 'receipt', cn: '收据', tip: 'p 不发音' },
      { id: 't11', word: 'colleague', cn: '同事', tip: '双写 l，结尾 gue' },
      { id: 't12', word: 'separate', cn: '分开的', tip: '中间是 a 不是 e（a rat）' },
    ],
  },
  {
    id: 'dict-campus',
    title: '校园设施与课程词',
    subtitle: 'Part 2 / Part 3 答案高频词',
    category: '学术校园',
    color: '#1CB0F6',
    entries: [
      { id: 'c1', word: 'lecture', cn: '讲座' },
      { id: 'c2', word: 'seminar', cn: '研讨会' },
      { id: 'c3', word: 'tutorial', cn: '导师辅导课' },
      { id: 'c4', word: 'assignment', cn: '作业任务', tip: '双写 s，gn 组合' },
      { id: 'c5', word: 'deadline', cn: '截止日期' },
      { id: 'c6', word: 'scholarship', cn: '奖学金' },
      { id: 'c7', word: 'orientation', cn: '新生入学说明' },
      { id: 'c8', word: 'extension', cn: '延期', tip: '结尾 sion' },
      { id: 'c9', word: 'dissertation', cn: '学位论文', tip: '双写 s' },
      { id: 'c10', word: 'cafeteria', cn: '自助餐厅' },
    ],
  },
  {
    id: 'dict-daily',
    title: '住宿交通与预订词',
    subtitle: 'Part 1 填表实战词库',
    category: '生活场景',
    color: '#FF9600',
    entries: [
      { id: 'l1', word: 'deposit', cn: '押金、定金' },
      { id: 'l2', word: 'reception', cn: '前台接待处' },
      { id: 'l3', word: 'passport', cn: '护照' },
      { id: 'l4', word: 'insurance', cn: '保险', tip: '结尾 ance' },
      { id: 'l5', word: 'discount', cn: '折扣' },
      { id: 'l6', word: 'refund', cn: '退款' },
      { id: 'l7', word: 'balcony', cn: '阳台' },
      { id: 'l8', word: 'basement', cn: '地下室' },
      { id: 'l9', word: 'postcode', cn: '邮政编码' },
      { id: 'l10', word: 'furniture', cn: '家具（不可数）' },
    ],
  },
  {
    id: 'dict-nature',
    title: '自然生态与科研词',
    subtitle: 'Part 4 学术讲座必备词',
    category: '自然环境',
    color: '#CE82FF',
    entries: [
      { id: 'n1', word: 'species', cn: '物种（单复同形）' },
      { id: 'n2', word: 'habitat', cn: '栖息地' },
      { id: 'n3', word: 'migration', cn: '迁徙' },
      { id: 'n4', word: 'renewable', cn: '可再生的' },
      { id: 'n5', word: 'emission', cn: '排放物', tip: '双写 s' },
      { id: 'n6', word: 'agriculture', cn: '农业' },
      { id: 'n7', word: 'drought', cn: '干旱', tip: '结尾 ought' },
      { id: 'n8', word: 'erosion', cn: '侵蚀、流失' },
      { id: 'n9', word: 'pollutant', cn: '污染物', tip: '结尾 ant' },
      { id: 'n10', word: 'conservation', cn: '保护、保存' },
    ],
  },
  {
    id: 'dict-business',
    title: '商业职场与金融',
    subtitle: 'Part 1 / Part 4 经济与求职高频词',
    category: '商业职场',
    color: '#0EA5E9',
    entries: [
      { id: 'b1', word: 'colleague', cn: '同事', tip: '双写 l + gue' },
      { id: 'b2', word: 'salary', cn: '薪水' },
      { id: 'b3', word: 'budget', cn: '预算', tip: '不要漏掉 d' },
      { id: 'b4', word: 'insurance', cn: '保险' },
      { id: 'b5', word: 'deadline', cn: '截止期限' },
      { id: 'b6', word: 'conference', cn: '学术/商业会议', tip: 'erence' },
      { id: 'b7', word: 'investment', cn: '投资' },
      { id: 'b8', word: 'subsidy', cn: '政府补贴' },
      { id: 'b9', word: 'profit', cn: '利润' },
      { id: 'b10', word: 'commercial', cn: '商业的', tip: '双写 m' },
      { id: 'b11', word: 'contract', cn: '合同' },
      { id: 'b12', word: 'committee', cn: '委员会', tip: '双写 m、t、e！' },
    ],
  },
  {
    id: 'dict-health',
    title: '健康医疗与饮食',
    subtitle: '高频生活/科普答案词',
    category: '健康医疗',
    color: '#10B981',
    entries: [
      { id: 'h1', word: 'symptom', cn: '症状', tip: 'ymp 组合' },
      { id: 'h2', word: 'allergy', cn: '过敏', tip: '双写 l' },
      { id: 'h3', word: 'nutrition', cn: '营养' },
      { id: 'h4', word: 'vitamin', cn: '维生素' },
      { id: 'h5', word: 'protein', cn: '蛋白质', tip: 'ei 顺序别反' },
      { id: 'h6', word: 'obesity', cn: '肥胖症' },
      { id: 'h7', word: 'medicine', cn: '药物；医学' },
      { id: 'h8', word: 'vaccine', cn: '疫苗', tip: '双写 c' },
      { id: 'h9', word: 'therapy', cn: '治疗、疗法' },
      { id: 'h10', word: 'hygiene', cn: '卫生', tip: 'i-e 顺序' },
      { id: 'h11', word: 'prescription', cn: '处方' },
      { id: 'h12', word: 'sedentary', cn: '久坐的' },
    ],
  },
  {
    id: 'dict-culture',
    title: '建筑艺术与人文',
    subtitle: 'Part 2 博物馆导览高频词',
    category: '人文艺术',
    color: '#F59E0B',
    entries: [
      { id: 'a1', word: 'exhibition', cn: '展览', tip: 'h 不发音' },
      { id: 'a2', word: 'museum', cn: '博物馆' },
      { id: 'a3', word: 'gallery', cn: '画廊/展厅', tip: '双写 l' },
      { id: 'a4', word: 'sculpture', cn: '雕塑' },
      { id: 'a5', word: 'architecture', cn: '建筑学' },
      { id: 'a6', word: 'heritage', cn: '文化遗产' },
      { id: 'a7', word: 'theatre', cn: '剧院（美 theater）' },
      { id: 'a8', word: 'orchestra', cn: '管弦乐队' },
      { id: 'a9', word: 'portrait', cn: '肖像画' },
      { id: 'a10', word: 'souvenir', cn: '纪念品', tip: '结尾 ir' },
      { id: 'a11', word: 'cathedral', cn: '大教堂' },
      { id: 'a12', word: 'archaeology', cn: '考古学' },
    ],
  },
  {
    id: 'dict-research',
    title: '学术研究与方法论',
    subtitle: 'Part 3 导师讨论与 Part 4 讲座',
    category: '科研方法',
    color: '#8B5CF6',
    entries: [
      { id: 'r1', word: 'hypothesis', cn: '假设' },
      { id: 'r2', word: 'statistics', cn: '统计学数据' },
      { id: 'r3', word: 'sample', cn: '样本' },
      { id: 'r4', word: 'evidence', cn: '证据' },
      { id: 'r5', word: 'conclusion', cn: '结论' },
      { id: 'r6', word: 'variable', cn: '变量' },
      { id: 'r7', word: 'interview', cn: '访谈' },
      { id: 'r8', word: 'methodology', cn: '研究方法论' },
      { id: 'r9', word: 'references', cn: '参考文献' },
      { id: 'r10', word: 'journal', cn: '学术期刊' },
      { id: 'r11', word: 'feedback', cn: '反馈意见' },
      { id: 'r12', word: 'participant', cn: '参与者' },
    ],
  },
  {
    id: 'dict-transport',
    title: '交通方位与地址词',
    subtitle: 'Part 1 填表 + Part 2 地图题必背',
    category: '地址交通',
    color: '#EC4899',
    entries: [
      { id: 'p1', word: 'avenue', cn: '林荫大道' },
      { id: 'p2', word: 'roundabout', cn: '环岛路口' },
      { id: 'p3', word: 'pedestrian', cn: '行人' },
      { id: 'p4', word: 'intersection', cn: '十字路口' },
      { id: 'p5', word: 'suburb', cn: '郊区' },
      { id: 'p6', word: 'corridor', cn: '走廊', tip: '双写 r' },
      { id: 'p7', word: 'opposite', cn: '在对面', tip: '双写 p' },
      { id: 'p8', word: 'adjacent', cn: '毗邻的' },
      { id: 'p9', word: 'terminal', cn: '航站楼' },
      { id: 'p10', word: 'ferry', cn: '渡轮' },
      { id: 'p11', word: 'commuter', cn: '通勤者', tip: '双写 m' },
      { id: 'p12', word: 'timetable', cn: '时刻表' },
    ],
  },
];
