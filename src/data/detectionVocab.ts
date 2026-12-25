/**
 * 开放词表检测用的提示词。
 *
 * OWLv2 会根据这些英文描述在照片里找物体；同一个 `word` 下的多个 prompts
 * 视为同义词，取分数最高的检测结果。`word` 必须能在本地词库中查到。
 *
 * 这里刻意只放日常高频、可单独成词的具体物体，避免加入 "food"、"meal" 这类
 * 过于宽泛的词，否则它们容易抢走具体物体的标签。
 */
export interface DetectionGroup {
  word: string
  prompts: string[]
  /** 加在原始置信度上的小幅先验，用于区分语义相近的标签（如 porridge / soup） */
  bonus?: number
  /** 该类别要求的最低原始置信度，用于压掉液体食物在金属餐盘格里的误检 */
  minScore?: number
  /** 该类别允许的最大检测框面积（占整张图的比例）；小件物体不应覆盖太大区域 */
  maxArea?: number
  /** 容器类物体：当内部还有别的物体时，圆点会避开这些物体，落在容器空白处 */
  container?: boolean
}

const g = (word: string, prompts: string[], extra: Omit<DetectionGroup, 'word' | 'prompts'> = {}): DetectionGroup => ({
  word,
  prompts,
  ...extra,
})

export const DETECTION_GROUPS: DetectionGroup[] = [
  // —— 人物与动物 ——
  g('person', ['person', 'man', 'woman', 'child']),
  g('cat', ['cat', 'kitten']),
  g('dog', ['dog', 'puppy']),
  g('bird', ['bird']),
  g('horse', ['horse']),
  g('sheep', ['sheep']),
  g('cow', ['cow']),
  g('elephant', ['elephant']),
  g('bear', ['bear']),
  g('zebra', ['zebra']),
  g('giraffe', ['giraffe']),
  g('fish', ['fish', 'cooked fish', 'grilled fish']),
  g('chicken', ['chicken', 'roast chicken', 'fried chicken']),

  // —— 交通与户外 ——
  g('bicycle', ['bicycle', 'bike']),
  g('car', ['car']),
  g('motorcycle', ['motorcycle']),
  g('bus', ['bus']),
  g('truck', ['truck']),
  g('train', ['train']),
  g('airplane', ['airplane', 'plane']),
  g('boat', ['boat']),
  g('traffic light', ['traffic light']),
  g('kite', ['kite']),
  g('ball', ['ball', 'soccer ball', 'basketball']),
  g('skateboard', ['skateboard']),
  g('umbrella', ['umbrella']),
  g('tree', ['tree']),
  g('flower', ['flower']),
  g('house', ['house']),
  g('building', ['building']),
  g('bridge', ['bridge']),

  // —— 家居 ——
  g('chair', ['chair'], { container: true }),
  g('sofa', ['sofa', 'couch'], { container: true, minScore: 0.3 }),
  g('bed', ['bed'], { container: true }),
  g('shelf', ['shelf', 'bookshelf'], { container: true }),
  g('bench', ['bench'], { container: true }),
  g('table', ['table', 'dining table'], { container: true }),
  g('desk', ['desk'], { container: true }),
  g('plant', ['plant', 'potted plant', 'houseplant']),
  g('vase', ['vase']),
  g('lamp', ['lamp', 'table lamp', 'floor lamp']),
  g('clock', ['clock', 'wall clock']),
  g('mirror', ['mirror']),
  g('bookcase', ['bookcase']),
  g('cabinet', ['cabinet']),
  g('drawer', ['drawer']),
  g('door', ['door']),
  g('window', ['window'], { minScore: 0.3 }),
  g('notebook', ['notebook', 'notepad', 'spiral notebook', 'writing pad', 'notebook page'], { minScore: 0.25 }),
  g('newspaper', ['newspaper'], { minScore: 0.35 }),
  g('paper', ['paper'], { minScore: 0.3 }),
  g('curtain', ['curtain']),
  g('pillow', ['pillow']),
  g('blanket', ['blanket']),
  g('towel', ['towel']),
  g('basket', ['basket']),
  g('box', ['box']),
  g('trash can', ['trash can', 'garbage can', 'trash bin']),
  g('sink', ['sink']),
  g('toilet', ['toilet']),
  g('stove', ['stove']),
  g('oven', ['oven']),
  g('microwave', ['microwave']),
  g('refrigerator', ['refrigerator', 'fridge']),
  g('toaster', ['toaster']),
  g('kettle', ['kettle'], { minScore: 0.3 }),
  // 金属碗/锅装液体时，模型容易把碗同时认成 pot / pan；
  // 负先验让具体食物标签优先，但真正的空锅（分数通常 >0.7）仍然能显示。
  g('pot', ['pot', 'cooking pot'], { bonus: -0.2 }),
  g('pan', ['pan', 'frying pan'], { bonus: -0.2 }),
  g('candle', ['candle']),
  g('fan', ['fan']),
  g('air conditioner', ['air conditioner']),

  // —— 餐具与食物 ——
  g('bowl', ['bowl'], { minScore: 0.35 }),
  g('plate', ['plate'], { container: true, minScore: 0.28 }),
  g('tray', ['tray', 'food tray', 'cafeteria tray', 'lunch tray', 'metal tray'], {
    container: true,
  }),
  g('cup', ['cup', 'tea cup'], { minScore: 0.3 }),
  g('mug', ['mug', 'coffee mug']),
  g('wine glass', ['wine glass'], { minScore: 0.45 }),
  g('bottle', ['bottle', 'water bottle']),
  g('glass', ['glass', 'drinking glass'], { minScore: 0.35 }),
  g('fork', ['fork'], { minScore: 0.4 }),
  g('knife', ['knife'], { minScore: 0.45 }),
  g('spoon', ['spoon', 'metal spoon', 'soup spoon'], { maxArea: 0.1 }),
  g('chopsticks', ['chopsticks', 'chopstick', 'a pair of chopsticks', 'black chopsticks'], { maxArea: 0.12 }),
  g('egg', ['egg', 'boiled egg', 'fried egg', 'eggs']),
  g('bread', ['bread', 'toast', 'bread roll']),
  g('steamed bun', ['steamed bun', 'steamed stuffed bun', 'stuffed bun', 'baozi', 'bun']),
  g('sandwich', ['sandwich']),
  g('hamburger', ['hamburger', 'burger']),
  g('pizza', ['pizza']),
  g('hot dog', ['hot dog']),
  g('french fries', ['french fries', 'fries']),
  g('cake', ['cake']),
  g('donut', ['donut', 'doughnut']),
  g('cookie', ['cookie', 'biscuit']),
  g('chocolate', ['chocolate']),
  g('ice cream', ['ice cream']),
  g('porridge', ['porridge', 'congee', 'rice porridge', 'bowl of porridge', 'bowl of congee'], {
    bonus: 0.04,
    minScore: 0.3,
  }),
  g('soup', ['soup', 'bowl of soup', 'broth'], { minScore: 0.3 }),
  // 不加入泛化的 "yogurt drink"：金属餐盘的空格子经常被它误判成酸奶。
  g('yogurt', ['yogurt pouch', 'yogurt bag', 'yogurt package', 'yogurt cup', 'yogurt tub']),
  g('milk', ['milk', 'milk carton', 'milk bottle', 'glass of milk', 'milk pouch'], { minScore: 0.35 }),
  g('cheese', ['cheese']),
  g('rice', ['rice', 'bowl of rice', 'white rice', 'fried rice']),
  g('noodles', ['noodles', 'noodle soup', 'pasta']),
  g('dumpling', ['dumpling', 'dumplings', 'jiaozi']),
  g('shredded potato', ['shredded potato', 'stir-fried shredded potato', 'potato strips', 'potato shreds']),
  g('potato', ['potato', 'baked potato']),
  g('carrot', ['carrot']),
  g('broccoli', ['broccoli']),
  g('tomato', ['tomato']),
  g('salad', ['salad']),
  g('apple', ['apple']),
  g('banana', ['banana']),
  g('orange', ['orange']),
  g('strawberry', ['strawberry']),
  g('grape', ['grape']),
  g('watermelon', ['watermelon']),
  g('lemon', ['lemon']),
  g('peach', ['peach']),
  g('pear', ['pear']),
  g('steak', ['steak']),
  g('coffee', ['coffee', 'cup of coffee', 'latte', 'black coffee', 'americano', 'iced coffee', 'espresso'], {
    minScore: 0.3,
  }),
  g('tea', ['tea', 'cup of tea']),
  g('juice', ['juice', 'orange juice'], { minScore: 0.35 }),

  // —— 电子与数码 ——
  g('laptop', ['laptop']),
  g('computer', ['computer', 'desktop computer', 'monitor', 'computer monitor']),
  g('keyboard', ['keyboard']),
  g('mouse', ['mouse', 'computer mouse']),
  g('phone', ['cell phone', 'smartphone', 'phone', 'mobile phone']),
  g('tablet', ['tablet']),
  g('television', ['television', 'tv']),
  g('camera', ['camera'], { minScore: 0.3 }),
  g('headphones', ['headphones', 'headphone', 'earphones'], { minScore: 0.3 }),
  g('speaker', ['speaker', 'bluetooth speaker']),
  g('printer', ['printer'], { minScore: 0.5 }),
  g('remote', ['remote control', 'remote']),
  g('watch', ['watch', 'wristwatch', 'smartwatch']),
  g('charger', ['charger', 'phone charger']),
  g('cable', ['cable', 'charging cable']),

  // —— 文具与随身物品 ——
  g('book', ['book']),
  g('pen', ['pen']),
  g('pencil', ['pencil']),
  g('eraser', ['eraser']),
  g('ruler', ['ruler']),
  g('scissors', ['scissors']),
  g('magazine', ['magazine']),
  g('map', ['map']),
  g('key', ['key', 'keys']),
  g('wallet', ['wallet'], { minScore: 0.3 }),
  g('glasses', ['glasses', 'eyeglasses']),
  g('sunglasses', ['sunglasses']),
  g('ring', ['ring']),
  g('backpack', ['backpack']),
  g('handbag', ['handbag', 'purse']),
  g('suitcase', ['suitcase', 'luggage']),
  g('tie', ['tie', 'necktie']),

  // —— 服饰 ——
  g('hat', ['hat']),
  g('cap', ['cap', 'baseball cap']),
  g('shoe', ['shoe', 'sneaker', 'sneakers', 'running shoes']),
  g('boot', ['boot', 'boots']),
  g('sock', ['sock', 'socks']),
  g('shirt', ['shirt']),
  g('T-shirt', ['t-shirt', 'tee shirt']),
  g('jacket', ['jacket']),
  g('coat', ['coat']),
  g('sweater', ['sweater']),
  g('dress', ['dress']),
  g('skirt', ['skirt']),
  g('pants', ['pants', 'trousers']),
  g('jeans', ['jeans']),
  g('shorts', ['shorts']),
  g('glove', ['glove', 'gloves']),
  g('scarf', ['scarf']),
  g('belt', ['belt']),

  // —— 其他常见小物 ——
  g('coin', ['coin'], { minScore: 0.25 }),
  g('gift', ['gift', 'present']),
  g('balloon', ['balloon']),
  g('toy', ['toy']),
  g('doll', ['doll']),
  g('robot', ['robot']),
  g('teddy bear', ['teddy bear']),
  g('toothbrush', ['toothbrush']),
  g('toothpaste', ['toothpaste']),
  g('soap', ['soap']),
  g('brush', ['brush']),
  g('comb', ['comb']),
]

export const PROMPT_GROUPS: Array<{ prompt: string; group: DetectionGroup }> = DETECTION_GROUPS.flatMap((group) =>
  group.prompts.map((prompt) => ({ prompt, group })),
)
