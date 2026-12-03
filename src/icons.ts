/**
 * Иконки категорий (линейные, Lucide). Категория хранит ключ иконки (`icon`), эмодзи не используем.
 */
import type { LucideIcon } from 'lucide-react'
import {
  Activity, Apple, ArrowLeftRight, Award, Baby, Banknote, Bath, Beer, Bike, BookOpen, Briefcase, Building2, Bus, Cake, CalendarClock,
  Camera, Car, CarTaxiFront, Carrot, Cat, Cigarette, CircleDollarSign, CircleEllipsis, CircleParking, Cloud, Code, Coffee, Coins,
  Compass, CreditCard, Croissant, CupSoda, Dog, Drama, Droplets, Dumbbell, Film, Flame, Flower2, Footprints, Fuel, Gamepad2, Gem,
  Gift, Glasses, GraduationCap, HandCoins, Handshake, Headphones, Heart, HeartHandshake, HeartPulse, Hotel, House, IceCreamCone,
  KeyRound, Landmark, Laptop, Leaf, Lightbulb, Martini, Medal, Monitor, Mountain, Music, Package, PartyPopper, PawPrint, Percent,
  Phone, PiggyBank, Pill, Pizza, Plane, Plug, Popcorn, Receipt, Repeat, Sandwich, Scale, Scissors, Shield, Shirt, ShoppingBag,
  ShoppingBasket, ShoppingCart, Smartphone, Sofa, Sparkles, Stethoscope, Store, Tag, Tent, Ticket, TrainFront, TramFront,
  TreePalm, TrendingUp, Trophy, Tv, Umbrella, Users, Utensils, Wallet, Wifi, Wine, Wrench, Zap,
} from 'lucide-react'

export interface IconDef { key: string, label: string, Icon: LucideIcon }

export const ICON_GROUPS: { title: string, icons: IconDef[] }[] = [
  { title: 'Еда', icons: [
    { key: 'utensils', label: 'Еда', Icon: Utensils },
    { key: 'shopping-cart', label: 'Продукты', Icon: ShoppingCart },
    { key: 'shopping-basket', label: 'Корзина', Icon: ShoppingBasket },
    { key: 'coffee', label: 'Кофе', Icon: Coffee },
    { key: 'pizza', label: 'Пицца', Icon: Pizza },
    { key: 'sandwich', label: 'Перекус', Icon: Sandwich },
    { key: 'croissant', label: 'Выпечка', Icon: Croissant },
    { key: 'apple', label: 'Фрукты', Icon: Apple },
    { key: 'carrot', label: 'Овощи', Icon: Carrot },
    { key: 'ice-cream', label: 'Сладкое', Icon: IceCreamCone },
    { key: 'cup-soda', label: 'Напитки', Icon: CupSoda },
    { key: 'beer', label: 'Пиво', Icon: Beer },
    { key: 'wine', label: 'Вино', Icon: Wine },
    { key: 'martini', label: 'Бар', Icon: Martini },
  ] },
  { title: 'Транспорт', icons: [
    { key: 'taxi', label: 'Такси', Icon: CarTaxiFront },
    { key: 'bus', label: 'Автобус', Icon: Bus },
    { key: 'car', label: 'Машина', Icon: Car },
    { key: 'fuel', label: 'Топливо', Icon: Fuel },
    { key: 'parking', label: 'Парковка', Icon: CircleParking },
    { key: 'train', label: 'Поезд', Icon: TrainFront },
    { key: 'tram', label: 'Трамвай', Icon: TramFront },
    { key: 'bike', label: 'Велосипед', Icon: Bike },
    { key: 'plane', label: 'Самолёт', Icon: Plane },
  ] },
  { title: 'Дом и связь', icons: [
    { key: 'house', label: 'Жильё', Icon: House },
    { key: 'key', label: 'Аренда', Icon: KeyRound },
    { key: 'lightbulb', label: 'Свет', Icon: Lightbulb },
    { key: 'flame', label: 'Газ', Icon: Flame },
    { key: 'droplets', label: 'Вода', Icon: Droplets },
    { key: 'plug', label: 'Электричество', Icon: Plug },
    { key: 'wifi', label: 'Интернет', Icon: Wifi },
    { key: 'phone', label: 'Связь', Icon: Phone },
    { key: 'smartphone', label: 'Телефон', Icon: Smartphone },
    { key: 'sofa', label: 'Мебель', Icon: Sofa },
    { key: 'wrench', label: 'Ремонт', Icon: Wrench },
    { key: 'bath', label: 'Быт', Icon: Bath },
  ] },
  { title: 'Техника и подписки', icons: [
    { key: 'laptop', label: 'Ноутбук', Icon: Laptop },
    { key: 'monitor', label: 'Компьютер', Icon: Monitor },
    { key: 'code', label: 'Сервисы', Icon: Code },
    { key: 'cloud', label: 'Облако', Icon: Cloud },
    { key: 'repeat', label: 'Подписки', Icon: Repeat },
    { key: 'headphones', label: 'Наушники', Icon: Headphones },
    { key: 'gamepad', label: 'Игры', Icon: Gamepad2 },
    { key: 'tv', label: 'ТВ', Icon: Tv },
  ] },
  { title: 'Здоровье и уход', icons: [
    { key: 'heart-pulse', label: 'Здоровье', Icon: HeartPulse },
    { key: 'pill', label: 'Аптека', Icon: Pill },
    { key: 'stethoscope', label: 'Врач', Icon: Stethoscope },
    { key: 'dumbbell', label: 'Спорт', Icon: Dumbbell },
    { key: 'activity', label: 'Активность', Icon: Activity },
    { key: 'scissors', label: 'Стрижка', Icon: Scissors },
    { key: 'sparkles', label: 'Красота', Icon: Sparkles },
    { key: 'shirt', label: 'Одежда', Icon: Shirt },
    { key: 'footprints', label: 'Обувь', Icon: Footprints },
    { key: 'glasses', label: 'Очки', Icon: Glasses },
    { key: 'gem', label: 'Украшения', Icon: Gem },
    { key: 'cigarette', label: 'Сигареты', Icon: Cigarette },
    { key: 'shield', label: 'Защита', Icon: Shield },
  ] },
  { title: 'Люди и праздники', icons: [
    { key: 'heart', label: 'Любимые', Icon: Heart },
    { key: 'users', label: 'Семья', Icon: Users },
    { key: 'baby', label: 'Дети', Icon: Baby },
    { key: 'dog', label: 'Собака', Icon: Dog },
    { key: 'cat', label: 'Кошка', Icon: Cat },
    { key: 'paw', label: 'Питомцы', Icon: PawPrint },
    { key: 'gift', label: 'Подарки', Icon: Gift },
    { key: 'party', label: 'Праздники', Icon: PartyPopper },
    { key: 'cake', label: 'День рождения', Icon: Cake },
    { key: 'flower', label: 'Цветы', Icon: Flower2 },
    { key: 'heart-handshake', label: 'Помощь', Icon: HeartHandshake },
  ] },
  { title: 'Отдых и развитие', icons: [
    { key: 'palm', label: 'Отдых', Icon: TreePalm },
    { key: 'tent', label: 'Поход', Icon: Tent },
    { key: 'mountain', label: 'Путешествия', Icon: Mountain },
    { key: 'compass', label: 'Экскурсии', Icon: Compass },
    { key: 'hotel', label: 'Отель', Icon: Hotel },
    { key: 'film', label: 'Кино', Icon: Film },
    { key: 'popcorn', label: 'Развлечения', Icon: Popcorn },
    { key: 'drama', label: 'Театр', Icon: Drama },
    { key: 'music', label: 'Музыка', Icon: Music },
    { key: 'ticket', label: 'Билеты', Icon: Ticket },
    { key: 'camera', label: 'Фото', Icon: Camera },
    { key: 'book', label: 'Книги', Icon: BookOpen },
    { key: 'graduation', label: 'Учёба', Icon: GraduationCap },
    { key: 'leaf', label: 'Природа', Icon: Leaf },
  ] },
  { title: 'Деньги и работа', icons: [
    { key: 'wallet', label: 'Кошелёк', Icon: Wallet },
    { key: 'banknote', label: 'Зарплата', Icon: Banknote },
    { key: 'coins', label: 'Мелочь', Icon: Coins },
    { key: 'hand-coins', label: 'Подработка', Icon: HandCoins },
    { key: 'briefcase', label: 'Работа', Icon: Briefcase },
    { key: 'trending-up', label: 'Инвестиции', Icon: TrendingUp },
    { key: 'piggy-bank', label: 'Накопления', Icon: PiggyBank },
    { key: 'credit-card', label: 'Карта', Icon: CreditCard },
    { key: 'landmark', label: 'Банк', Icon: Landmark },
    { key: 'building', label: 'Налоги', Icon: Building2 },
    { key: 'percent', label: 'Проценты', Icon: Percent },
    { key: 'scale', label: 'Пересчёт', Icon: Scale },
    { key: 'receipt', label: 'Счета', Icon: Receipt },
    { key: 'calendar-clock', label: 'Платежи', Icon: CalendarClock },
    { key: 'dollar', label: 'Валюта', Icon: CircleDollarSign },
    { key: 'award', label: 'Бонус', Icon: Award },
    { key: 'medal', label: 'Премия', Icon: Medal },
    { key: 'trophy', label: 'Выигрыш', Icon: Trophy },
    { key: 'handshake', label: 'Сделки', Icon: Handshake },
    { key: 'package', label: 'Перепродажа', Icon: Package },
    { key: 'store', label: 'Магазин', Icon: Store },
    { key: 'shopping-bag', label: 'Покупки', Icon: ShoppingBag },
    { key: 'umbrella', label: 'Страховка', Icon: Umbrella },
    { key: 'zap', label: 'Срочное', Icon: Zap },
    { key: 'tag', label: 'Метка', Icon: Tag },
    { key: 'other', label: 'Другое', Icon: CircleEllipsis },
  ] },
]

const ALL = new Map(ICON_GROUPS.flatMap(g => g.icons).map(i => [i.key, i]))

export function iconOf(key: string | undefined): LucideIcon {
  return ALL.get(key ?? '')?.Icon ?? CircleEllipsis
}

export const iconLabel = (key: string) => ALL.get(key)?.label ?? key

export const TransferIcon = ArrowLeftRight

// ---------- Подбор иконки по эмодзи и названию ----------

const EMOJI: [RegExp, string][] = [
  [/🍔|🍕|🍟|🍜|🍱|🥗|🍽|🍴/u, 'utensils'], [/☕/u, 'coffee'], [/🍾|🎉|🎊|🥳/u, 'party'], [/🍺|🍻/u, 'beer'], [/🍷|🥂/u, 'wine'],
  [/🚖|🚕/u, 'taxi'], [/🚐|🚌|🚎/u, 'bus'], [/🚗|🚙/u, 'car'], [/⛽/u, 'fuel'], [/✈|🛫/u, 'plane'], [/🚆|🚄/u, 'train'],
  [/📲|📱|☎/u, 'smartphone'], [/💻|👨‍💻|🖥/u, 'laptop'], [/🎮/u, 'gamepad'],
  [/❤|💕|💖|💗|😍/u, 'heart'], [/💪|🏋/u, 'dumbbell'], [/🧘|💊|🏥|🩺/u, 'heart-pulse'], [/💇|✂/u, 'scissors'], [/💄|💅/u, 'sparkles'],
  [/👔|👕|👗|👖/u, 'shirt'], [/👟|👞/u, 'footprints'], [/🚭|🚬/u, 'cigarette'], [/🎈|🎁/u, 'gift'],
  [/🪩|🏖|🌴|🏝/u, 'palm'], [/🎬|🍿/u, 'film'], [/🎵|🎶/u, 'music'], [/📚|📖/u, 'book'], [/🎓/u, 'graduation'],
  [/👫|👪|👨‍👩/u, 'users'], [/👶/u, 'baby'], [/🐶|🐕/u, 'dog'], [/🐱|🐈/u, 'cat'],
  [/💰|💵|💸/u, 'banknote'], [/🏦/u, 'landmark'], [/💳/u, 'credit-card'], [/🏅|🎖/u, 'award'], [/🏆/u, 'trophy'], [/🏠|🏡/u, 'house'],
]

const WORDS: [RegExp, string][] = [
  [/еда|продукт|магаз|супермаркет|food|grocer/i, 'shopping-cart'], [/кафе|ресторан|обед|ужин|завтрак/i, 'utensils'],
  [/кофе|coffee/i, 'coffee'], [/такс|taxi|uber|yandex go|болт/i, 'taxi'], [/маршр|марша|автобус|транспорт|проезд/i, 'bus'],
  [/бензин|топлив|заправ/i, 'fuel'], [/машин|авто/i, 'car'], [/самол|авиа|перел/i, 'plane'],
  [/жиль|аренд|квартир|ипотек/i, 'house'], [/коммун|свет|электр/i, 'lightbulb'], [/интернет|wi-?fi/i, 'wifi'],
  [/связь|мобил/i, 'phone'], [/телефон|смартфон|iphone/i, 'smartphone'], [/подписк|subscr/i, 'repeat'], [/saas|сервис|хостинг|домен/i, 'code'],
  [/здоров|аптек|лекар|врач|медиц/i, 'heart-pulse'], [/качал|спорт|зал|фитнес|трен/i, 'dumbbell'], [/стриж|парикмах|барбер/i, 'scissors'],
  [/красот|космет|маникюр/i, 'sparkles'], [/одежд|обув/i, 'shirt'], [/сигар|подик|жиж|вейп|табак/i, 'cigarette'],
  [/подар/i, 'gift'], [/праздн|вечерин|день рожд/i, 'party'], [/отдых|отпуск|путеш/i, 'palm'], [/кино|развлеч/i, 'popcorn'],
  [/учёб|учеб|курс|образов/i, 'graduation'], [/книг/i, 'book'], [/дет|ребён|ребен/i, 'baby'], [/семь|жизнь|друз/i, 'users'],
  [/питом|собак|кош[ек]/i, 'paw'], [/зарплат|зп|оклад|salary/i, 'banknote'], [/подработ|фриланс/i, 'hand-coins'],
  [/преми|бонус|кэшбэк|кешбек/i, 'award'], [/перекуп|перепрод/i, 'package'], [/инвест|дивиденд/i, 'trending-up'],
  [/процент|вклад|депозит/i, 'percent'], [/карт/i, 'credit-card'], [/банк/i, 'landmark'], [/налог/i, 'building'],
  [/остат/i, 'coins'], [/пересч|сверк|корректир/i, 'scale'], [/кошел/i, 'wallet'], [/накоп|отлож|копил/i, 'piggy-bank'], [/презик|презерв/i, 'shield'],
  [/любим|девушк|жена|муж|софа/i, 'heart'], [/др\.|друг|проч|other/i, 'other'],
]

export function guessIcon(name: string): string {
  // Сначала смысл названия («Подписки💵» — подписка, а не деньги), потом эмодзи
  const plain = stripEmoji(name)
  for (const [re, key] of WORDS) {
    if (re.test(plain))
      return key
  }
  for (const [re, key] of EMOJI) {
    if (re.test(name))
      return key
  }
  return 'tag'
}

/** Убирает эмодзи из названия: «Еда🍔» → «Еда». */
export function stripEmoji(name: string): string {
  return name
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️⃣]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
