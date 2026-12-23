import { app, BrowserWindow, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

app.setPath('userData', path.resolve('.smoke-ui'))
app.on('web-contents-created', (_, contents) => {
  contents.on('console-message', (event) => console.log(event.message))
  contents.on('preload-error', (_, file, error) => console.error(file, error))
})
async function checkAvailability(panel) {
  const run = (script) => panel.webContents.executeJavaScript(script)
  await run(`window.collibr.catalog({key:'clients',list:[{id:'c',name:'ШЕР',aliases:[]}]})`)
  await run(`window.collibr.catalog({key:'products',list:[
    {id:'short',name:'Огурцы колючие',aliases:['огурцы кол'],replacementId:'long'},
    {id:'long',name:'Огурцы длинные',aliases:['огурцы длин']}
  ]})`)
  await run("window.collibr.parse('ШЕР\\nогурцы кол\\nогурцы длин')")
  await sleep(200)
  async function output() {
    return run(
      "[...document.querySelectorAll('fieldset tbody tr')].map(row=>row.cells[4].querySelector('select')?.selectedOptions[0].textContent || row.cells[4].textContent)",
    )
  }
  const original = ['ШЕР', 'Огурцы колючие', 'Огурцы длинные']
  assert.deepEqual(await output(), original)
  for (const available of [false, true]) {
    await run(`(()=>{
      const stock=document.querySelector('select[aria-label="Наличие — Огурцы колючие"]')
      stock.value='${available}'
      stock.dispatchEvent(new Event('change',{bubbles:true}))
    })()`)
    await sleep(250)
    if (available) assert.deepEqual(await output(), original)
    else assert.deepEqual(await output(), ['ШЕР', 'Пустая строка', 'Огурцы длинные'])
  }
  console.log('PASS stock selector and preview')
}
async function check() {
  await import('../electron/main.js')
  for (let n = 0; n < 80; n++) {
    await sleep(150)
    const panel = BrowserWindow.getAllWindows().find((item) => item.isVisible())
    if (!panel) continue
    const tabs = await panel.webContents.executeJavaScript(
      "document.querySelectorAll('nav button').length",
    )
    if (!tabs) continue
    assert.equal(tabs, 5)
    console.log('PASS 5 tabs')
    const text = await panel.webContents.executeJavaScript('document.body.innerText')
    assert.match(text, /Мастер калибровки/)
    await panel.webContents.executeJavaScript("document.querySelector('nav button').click()")
    await sleep(180)
    const order = await panel.webContents.executeJavaScript(
      "document.querySelector('textarea')?.placeholder",
    )
    assert.match(order, /ШЕР/)
    for (const [index, expected] of [
      [2, 'Экспорт JSON'],
      [3, 'Псевдонимы'],
      [4, 'Глобальные клавиши'],
      [1, 'Мастер калибровки'],
    ]) {
      await panel.webContents.executeJavaScript(
        `document.querySelectorAll('nav button')[${index}].click()`,
      )
      await sleep(100)
      const body = await panel.webContents.executeJavaScript('document.body.innerText')
      assert.ok(body.includes(expected), expected)
      assert.doesNotMatch(body, /Добавить клиента|Добавить товар|Создать карточку/)
    }
    console.log('PASS preload, calibration and order screen')
    await checkAvailability(panel)
    await checkUnknowns(panel)
    await checkNames(panel)
    await checkRules(panel)
    return
  }
  throw new Error('Не отобразилась панель приложения')
}
async function checkUnknowns(panel) {
  const run = (script) => panel.webContents.executeJavaScript(script)
  await run(
    "window.collibr.catalog({key:'products',list:[{id:'banana',name:'',aliases:['Банан','Бананы']}]})",
  )
  await run("window.collibr.parse('НетКода\\nНовыйТовар')")
  await run("window.collibr.parse('НетКода\\nНовыйТовар')")
  await sleep(200)
  const afterRepeat = await run('window.collibr.snapshot()')
  assert.equal(afterRepeat.data.clients.length, 1)
  assert.equal(afterRepeat.data.products.length, 1)
  const text = await run('document.body.innerText')
  assert.match(text, /такого клиента нет в базе/)
  assert.match(text, /такого товара нет в базе/)
  assert.equal(await run("document.querySelectorAll('tbody input[name=name]').length"), 0)
  const invalid = await run("window.collibr.resolve({index:1,name:'Новая карточка',remember:true})")
  assert.ok(invalid.error)
  await run("window.collibr.parse('ШЕР\\nБананы 1 кг')")
  await sleep(200)
  assert.match(await run('document.body.innerText'), /Укажите наименование в 1С/)
  await run(
    "document.querySelector('tbody input[name=name]').value='Проверка 1С';document.querySelector('tbody form').requestSubmit()",
  )
  await sleep(300)
  const snapshot = await run('window.collibr.snapshot()')
  assert.equal(snapshot.data.products.length, 1)
  assert.equal(snapshot.data.products[0].name, 'Проверка 1С')
  console.log('PASS unknown client and item warnings and editing without creating new records')
}
async function checkNames(panel) {
  const run = (script) => panel.webContents.executeJavaScript(script)
  const file = path.join(app.getPath('userData'), 'names.csv')
  await writeFile(file, 'Код;Наименование\n1;Груша Конференция\n2;Груша Аббат\n3;Лук зеленый')
  const { showOpenDialog, showMessageBox } = dialog
  try {
    dialog.showOpenDialog = async () => ({ filePaths: [file] })
    dialog.showMessageBox = async () => ({ response: 0 })
    await run("window.collibr.transfer({key:'products',action:'names'})")
  } finally {
    Object.assign(dialog, { showOpenDialog, showMessageBox })
  }
  const parse = "window.collibr.parse('ШЕР\\nГруша 4 кг\\nЗЕЛ Лук')"
  await run(parse)
  await sleep(200)
  const selector = "document.querySelector('.product-choice')"
  const blocked =
    "[...document.querySelectorAll('button')].find(b=>b.textContent==='Показать план').disabled"
  assert.equal(await run(blocked), false)
  assert.match(await run("document.querySelector('fieldset tbody').innerText"), /Груша 4 кг/)
  assert.equal(await run(selector + '.options.length'), 2)
  assert.match(await run(selector + '.selectedOptions[0].textContent'), /Груша .*%/)
  const initial = await run(selector + '.value')
  await run(
    selector + '.selectedIndex=1;' + selector + ".dispatchEvent(new Event('change',{bubbles:true}))",
  )
  await sleep(250)
  assert.notEqual(await run(selector + '.value'), initial)
  assert.equal(await run(blocked), false)
  assert.match(
    await run(
      "document.querySelector('fieldset tbody tr:last-child .product-choice').selectedOptions[0].textContent",
    ),
    /^Лук зеленый · \d+%$/,
  )
  await run(parse)
  await sleep(200)
  assert.equal(await run(selector + '.value'), initial)
  assert.equal(await run(blocked), false)
  console.log('PASS import, automatic nearest, percent, manual override and next order')
}
async function checkRules(panel) {
  const run = (script) => panel.webContents.executeJavaScript(script)
  const parse = "window.collibr.parse('ШЕР\\nБаклажан имп\\nНаклажан крупный\\nбакл\\nбакжан')"
  await run(
    "window.collibr.catalog({key:'products',list:['Баклажан','Баклажан имп','Баклажан грунт'].map((name,i)=>({name,id:String(i),aliases:[]}))})",
  )
  await run(parse)
  await sleep(200)
  const root = "document.querySelector('select.product-choice')"
  assert.equal(await run(root + '.options.length'), 3)
  await run(
    "[...document.querySelectorAll('tbody button')].find(button=>button.textContent==='Правило для группы').click()",
  )
  await sleep(120)
  assert.equal(await run("document.querySelector('input[name=group]').value"), 'Баклажан')
  await run(
    "(()=>{const select=document.querySelector('select[name=targetId]');select.value='2';select.dispatchEvent(new Event('change',{bubbles:true}))})()",
  )
  await sleep(100)
  await run("document.querySelector('.rule-form').requestSubmit()")
  await sleep(300)
  const state = await run('window.collibr.snapshot()')
  assert.equal(state.data.rules.length, 1)
  assert.ok(state.data.rules[0].day)
  const values = "[...document.querySelectorAll('tbody tr')].slice(1).map(row=>row.cells[4].textContent)"
  assert.deepEqual(await run(values), Array(4).fill('Баклажан грунт'))
  await run(parse)
  await sleep(150)
  assert.deepEqual(await run(values), Array(4).fill('Баклажан грунт'))
  await run("window.collibr.rule({action:'remove',id:'" + state.data.rules[0].id + "'})")
  await sleep(150)
  assert.equal(await run(root + '.value'), '1')
  assert.equal(await run("document.querySelectorAll('.product-choice').length"), 4)
  console.log('PASS group rule from order, exact override, reparse and restoring dropdowns')
}
check()
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })
