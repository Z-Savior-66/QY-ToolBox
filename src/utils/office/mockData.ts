import type { Faker } from '@faker-js/faker'

export type MockDataset = 'users' | 'products' | 'companies' | 'addresses'
export type MockRow = Record<string, string | number>

interface Region {
  province: string
  city: string
  districts: string[]
  areaCode: string
  zipPrefix: string
}

// 使用真实行政区划与邮编前缀，避免 Faker 中文地址中混入境外地名
const REGIONS: Region[] = [
  { province: '北京市', city: '北京市', districts: ['东城区', '西城区', '朝阳区', '海淀区', '丰台区'], areaCode: '110105', zipPrefix: '100' },
  { province: '上海市', city: '上海市', districts: ['黄浦区', '徐汇区', '静安区', '浦东新区', '长宁区'], areaCode: '310101', zipPrefix: '200' },
  { province: '天津市', city: '天津市', districts: ['和平区', '河西区', '南开区', '滨海新区'], areaCode: '120101', zipPrefix: '300' },
  { province: '重庆市', city: '重庆市', districts: ['渝中区', '江北区', '南岸区', '沙坪坝区'], areaCode: '500103', zipPrefix: '400' },
  { province: '广东省', city: '广州市', districts: ['天河区', '越秀区', '海珠区', '白云区'], areaCode: '440106', zipPrefix: '510' },
  { province: '广东省', city: '深圳市', districts: ['南山区', '福田区', '罗湖区', '宝安区'], areaCode: '440305', zipPrefix: '518' },
  { province: '浙江省', city: '杭州市', districts: ['西湖区', '拱墅区', '滨江区', '余杭区'], areaCode: '330106', zipPrefix: '310' },
  { province: '江苏省', city: '南京市', districts: ['鼓楼区', '玄武区', '建邺区', '秦淮区'], areaCode: '320106', zipPrefix: '210' },
  { province: '江苏省', city: '苏州市', districts: ['姑苏区', '虎丘区', '吴中区', '相城区'], areaCode: '320505', zipPrefix: '215' },
  { province: '四川省', city: '成都市', districts: ['武侯区', '锦江区', '青羊区', '成华区'], areaCode: '510107', zipPrefix: '610' },
  { province: '湖北省', city: '武汉市', districts: ['武昌区', '江汉区', '洪山区', '汉阳区'], areaCode: '420106', zipPrefix: '430' },
  { province: '陕西省', city: '西安市', districts: ['雁塔区', '碑林区', '莲湖区', '未央区'], areaCode: '610113', zipPrefix: '710' },
  { province: '山东省', city: '济南市', districts: ['历下区', '市中区', '槐荫区', '历城区'], areaCode: '370102', zipPrefix: '250' },
  { province: '山东省', city: '青岛市', districts: ['市南区', '市北区', '崂山区', '黄岛区'], areaCode: '370202', zipPrefix: '266' },
  { province: '福建省', city: '福州市', districts: ['鼓楼区', '台江区', '仓山区', '晋安区'], areaCode: '350102', zipPrefix: '350' },
  { province: '福建省', city: '厦门市', districts: ['思明区', '湖里区', '集美区', '海沧区'], areaCode: '350203', zipPrefix: '361' },
  { province: '湖南省', city: '长沙市', districts: ['岳麓区', '芙蓉区', '天心区', '开福区'], areaCode: '430104', zipPrefix: '410' },
  { province: '河南省', city: '郑州市', districts: ['金水区', '中原区', '二七区', '管城回族区'], areaCode: '410105', zipPrefix: '450' },
  { province: '辽宁省', city: '沈阳市', districts: ['和平区', '沈河区', '大东区', '铁西区'], areaCode: '210102', zipPrefix: '110' },
  { province: '云南省', city: '昆明市', districts: ['五华区', '盘龙区', '官渡区', '西山区'], areaCode: '530102', zipPrefix: '650' },
]

const STREETS = [
  '人民路',
  '建设路',
  '中山路',
  '解放路',
  '新华路',
  '长江路',
  '黄河路',
  '文化路',
  '科技路',
  '迎宾大道',
  '和平街',
  '振兴路',
  '青年路',
  '滨江路',
  '学府路',
]

const JOB_TITLES = [
  '产品经理',
  '前端工程师',
  '后端工程师',
  '测试工程师',
  'UI 设计师',
  '运营专员',
  '市场经理',
  '销售代表',
  '人力资源专员',
  '财务分析师',
  '数据分析师',
  '项目经理',
  '客户成功经理',
  '内容编辑',
]

const INDUSTRIES = [
  '互联网',
  '电子商务',
  '人工智能',
  '软件开发',
  '智能制造',
  '金融服务',
  '教育培训',
  '医疗健康',
  '文化传媒',
  '物流运输',
  '新能源',
  '生物科技',
  '建筑设计',
  '旅游服务',
  '食品饮料',
]

const PRODUCT_CATEGORIES = [
  '数码配件',
  '家居生活',
  '服饰鞋包',
  '美妆个护',
  '食品饮料',
  '图书文娱',
  '运动户外',
  '母婴用品',
  '办公文具',
  '家用电器',
]

const ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
const ID_CHECK_CODES = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2']
const USCC_CHARS = '0123456789ABCDEFGHJKLMNPQRTUWXY'
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28]

let modulePromise: Promise<typeof import('@faker-js/faker')> | null = null

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function pickRegion(faker: Faker): Region {
  return faker.helpers.arrayElement(REGIONS)
}

function buildStreet(faker: Faker): string {
  return `${faker.helpers.arrayElement(STREETS)}${faker.number.int({ min: 1, max: 999 })}号`
}

function buildAddress(faker: Faker, region: Region): string {
  const city = region.city === region.province ? '' : region.city
  const district = faker.helpers.arrayElement(region.districts)
  return `${region.province}${city}${district}${buildStreet(faker)}`
}

function buildIdCard(faker: Faker, region: Region, birth: Date, gender: '男' | '女'): string {
  const body = `${region.areaCode}${birth.getFullYear()}${pad(birth.getMonth() + 1)}${pad(
    birth.getDate(),
  )}${faker.number.int({ min: 0, max: 9 })}${faker.number.int({ min: 0, max: 9 })}${
    gender === '男'
      ? faker.helpers.arrayElement([1, 3, 5, 7, 9])
      : faker.helpers.arrayElement([0, 2, 4, 6, 8])
  }`
  const sum = [...body].reduce(
    (total, char, index) => total + Number(char) * ID_WEIGHTS[index],
    0,
  )
  return `${body}${ID_CHECK_CODES[sum % 11]}`
}

function buildCreditCode(faker: Faker, region: Region): string {
  let body = `91${region.areaCode}`
  while (body.length < 17) body += faker.helpers.arrayElement([...USCC_CHARS])
  const sum = [...body].reduce(
    (total, char, index) => total + USCC_CHARS.indexOf(char) * USCC_WEIGHTS[index],
    0,
  )
  return `${body}${USCC_CHARS[(31 - (sum % 31)) % 31]}`
}

function buildPhone(faker: Faker): string {
  const second = faker.helpers.arrayElement(['3', '4', '5', '6', '7', '8', '9'])
  return `1${second}${faker.number.int({ min: 0, max: 9 })}${faker.string.numeric(8)}`
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function buildUser(faker: Faker): MockRow {
  const gender = faker.helpers.arrayElement(['男', '女'] as const)
  const region = pickRegion(faker)
  const birth = faker.date.birthdate({ min: 18, max: 60, mode: 'age' })
  return {
    姓名: faker.person.fullName(),
    性别: gender,
    手机号: buildPhone(faker),
    邮箱: faker.internet.email(),
    身份证号: buildIdCard(faker, region, birth, gender),
    出生日期: formatDate(birth),
    地址: buildAddress(faker, region),
    公司: faker.company.name(),
    职位: faker.helpers.arrayElement(JOB_TITLES),
  }
}

function buildProduct(faker: Faker): MockRow {
  return {
    商品名称: faker.commerce.productName(),
    价格: Number(faker.commerce.price({ min: 9, max: 999, dec: 2 })),
    类别: faker.helpers.arrayElement(PRODUCT_CATEGORIES),
    SKU: `SKU-${faker.string.alphanumeric({ length: 8, casing: 'upper' })}`,
    库存: faker.number.int({ min: 0, max: 999 }),
  }
}

function buildCompany(faker: Faker): MockRow {
  const region = pickRegion(faker)
  return {
    公司名称: faker.company.name(),
    行业: faker.helpers.arrayElement(INDUSTRIES),
    邮箱: faker.internet.email(),
    电话: buildPhone(faker),
    地址: buildAddress(faker, region),
    统一社会信用代码: buildCreditCode(faker, region),
  }
}

function buildAddressRow(faker: Faker): MockRow {
  const region = pickRegion(faker)
  return {
    省份: region.province,
    城市: region.city,
    区县: faker.helpers.arrayElement(region.districts),
    街道地址: buildStreet(faker),
    邮政编码: `${region.zipPrefix}${pad(faker.number.int({ min: 0, max: 999 }), 3)}`,
  }
}

/** 生成随机测试数据；Faker 中文数据集按需加载 */
export async function generateMockData(
  dataset: MockDataset,
  count: number,
): Promise<MockRow[]> {
  const { fakerZH_CN } = await (modulePromise ??= import('@faker-js/faker'))
  const faker = fakerZH_CN
  const total = Math.min(500, Math.max(1, Math.floor(count) || 1))
  const builders: Record<MockDataset, (item: Faker) => MockRow> = {
    users: buildUser,
    products: buildProduct,
    companies: buildCompany,
    addresses: buildAddressRow,
  }
  return Array.from({ length: total }, () => builders[dataset](faker))
}
