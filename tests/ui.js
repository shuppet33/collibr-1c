import { app, BrowserWindow } from 'electron'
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
    return run("[...document.querySelectorAll('fieldset tbody tr')].map(row=>row.cells[4].textContent)")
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
check()
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })
