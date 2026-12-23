const extraOrder =
  /(?:^|[^\p{L}])(?:до[\s-]*заказ|доп\.?\s*заказ|корректировка|отмена заявки|предзаказ)(?=$|[^\p{L}])/iu
const section =
  /^(?:основной список|зелень|соления|соленья|бар|кухня|кондитерка|вес округляем|качество|внимательно по качеству|новый клиент|безнал|наличка|бонус|наклейки|самый мягкий и спелый)$/iu
const service =
  /^(?:самовывоз|соглашени[ея]|прай[см]\s|тип[а]?\s+цен|за наличку|на ип |ип |ново ип |отдельн|отдель\.|накладн|доставка |счет |все по пакетам|вторая точка|ул\. |очень важный банкет|точный вес|сложить |клиент в стопе|по микро напишите)/iu
const herbs =
  /^(?:горох|укроп|петрушк[аи]|кинза|рук{1,2}ол{1,2}а|базилик|реган|мята|кервель|кресс(?: салат)?|санго|щавель|шпинат|ред корал|амарант|редис|горчица|мангольд|тархун|тимьян|розмарин|дайкон|лук зел(?:еный)?|зеленый лук)(?:\s|$)/iu
const pieces = /^(?:\d+(?:[.,]\d+)?\s*[-–—]?\s*)?шт(?:ук(?:[аи])?)?\.?(?:$|[^\p{L}])/iu

export function cleanLine(value) {
  return value.replace(/[*\\]/g, '').replace(/\s+/g, ' ').trim()
}
export function clientCode(line) {
  return cleanLine(line)
    .replace(/^кл[ит]ент(?:\s*[:\-—]\s*|\s+|$)/iu, '')
    .replace(/\s+(?:\([^)]*\)|наличка)$/iu, '')
    .trim()
}
export function isExtraOrder(line) {
  return extraOrder.test(line)
}
function removeNote(_, note) {
  const detail = note.trim().replace(/^только /i, '')
  if (
    /^(дешевый|дайкон|мягкий|красное|желто-зеленый|жёлто-зелёный|мелкие|длинный|средняя|крупный)$/iu.test(
      detail,
    )
  )
    return ' ' + detail + ' '
  return ' '
}
function productName(line) {
  const text = line
    .replace(/^[•·+—–-]\s*/u, '')
    .replace(/^\d{1,3}(?:[.)]\s*|\s+(?=[а-яё]+.*\d))/iu, '')
    .replace(/\(([^)]*)\)/g, removeNote)
    .replace(/\s+/g, ' ')
    .trim()
  if (
    !text ||
    section.test(text.replace(/[!:.]+$/, '')) ||
    service.test(text) ||
    /^(вес |в предзаказе |из белого винограда |морковь кор у нас |клиент |накладная|просто$)/iu.test(
      text,
    )
  )
    return ''
  if (/^(?:[‼❗]|[0-9]|ред$)|\?| вычерк| замена на |^нет | нет$|на предзаказ| добавила$/iu.test(text))
    return ''
  const amount = text.search(/\d|(?:^|\s)шт(?:ук[аи]?)?\.?$/iu)
  let name = text
  let unit = ''
  if (amount >= 0) {
    name = text.slice(0, amount)
    unit = text.slice(amount).trim()
  }
  name = name
    .replace(/[\s.,:;!~—–/-]+$/, '')
    .replace(/ весь что придет$/iu, '')
    .trim()
  if (/^бананы$/iu.test(name) && /желтые/iu.test(unit)) name += ' желтые'
  if (!name) return ''
  const explicit = /^микро\s*(?:зелень)?\s+/iu
  const normalized = name.toLowerCase().replace(/[ёë]/g, 'е')
  if (explicit.test(name) || (pieces.test(unit) && herbs.test(normalized))) {
    const kind = name.replace(explicit, '').replace(/^гороха$/iu, 'Горох')
    return 'Микрозелень ' + kind[0].toUpperCase() + kind.slice(1).toLowerCase()
  }
  return name
}
export function productParts(line) {
  const parts = cleanLine(line).split(
    /(?<=\d\s*(?:кг|шт|гр))\s+(?!вес\s)(?=[а-яё][а-яё -]*\s*\d+[.,]?\d*\s*(?:кг|шт|гр))/iu,
  )
  return parts
    .map((part) => ({ name: productName(part), source: (parts.length > 1 && part) || line.trim() }))
    .filter((part) => part.name)
}
export function productNames(line) {
  return productParts(line).map((part) => part.name)
}
