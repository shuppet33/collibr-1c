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
    await panel.webContents.executeJavaScript("document.querySelectorAll('nav button')[1].click()")
    await sleep(180)
    const order = await panel.webContents.executeJavaScript(
      "document.querySelector('textarea')?.placeholder",
    )
    assert.match(order, /ШЕР/)
    for (const [index, expected] of [
      [0, 'Запускать заявку из буфера'],
      [3, 'Экспорт JSON'],
      [1, 'Разобрать'],
      [4, 'Глобальные клавиши'],
      [2, 'Мастер калибровки'],
    ]) {
      await panel.webContents.executeJavaScript(
        `document.querySelectorAll('nav button')[${index}].click()`,
      )
      await sleep(100)
      const help = await panel.webContents.executeJavaScript(
        "(()=>{const icon=document.querySelector('summary[aria-label]'); icon.click(); return icon.parentElement.open && icon.nextElementSibling.innerText})()",
      )
      assert.ok(help.length > 30)
      const body = await panel.webContents.executeJavaScript('document.body.innerText')
      assert.ok(body.includes(expected), expected)
      assert.doesNotMatch(body, /Добавить клиента|Добавить товар|Создать карточку/)
    }
    console.log('PASS preload, calibration and order screen')
    await checkDatabase(panel)
    await checkUnmatched(panel)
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
  assert.match(invalid.error, /справочника/)
  await sleep(120)
  const warning = await run("document.querySelector('aside[role=alert]').innerText")
  assert.ok(warning.includes('Ошибка — ' + invalid.error))
  assert.ok(
    await run("Math.abs(document.querySelector('aside').getBoundingClientRect().bottom-innerHeight)<2"),
  )
  await run("document.querySelector('aside button').click()")
  await sleep(100)
  assert.equal(await run("!!document.querySelector('aside')"), false)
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
  const parse = "window.collibr.parse('ШЕР\\nГруша конф 4 кг\\nЗЕЛ Лук')"
  await run(parse)
  await sleep(200)
  const selector = "document.querySelector('select[aria-label^=Товар]')"
  const blocked =
    "[...document.querySelectorAll('button')].find(b=>b.textContent==='Показать план').disabled"
  assert.equal(await run(blocked), false)
  assert.match(await run("document.querySelector('fieldset tbody').innerText"), /Груша конф 4 кг/)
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
      "document.querySelector('fieldset tbody tr:last-child select[aria-label^=Товар]').selectedOptions[0].textContent",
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
  const root = "document.querySelector('select[aria-label^=Товар]')"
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
  await run("document.querySelector('form:has(input[name=group])').requestSubmit()")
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
  assert.equal(await run("document.querySelectorAll('select[aria-label^=Товар]').length"), 4)
  console.log('PASS group rule from order, exact override, reparse and restoring dropdowns')
}
check()
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

async function checkDatabase(panel) {
  const run = (script) => panel.webContents.executeJavaScript(script)
  await run("document.querySelectorAll('nav button')[3].click()")
  await sleep(120)
  await run("document.querySelector('[aria-label=Справочник] button:last-child').click()")
  await sleep(100)
  assert.match(await run("document.querySelector('thead').innerText"), /Код клиента/)
  await run("document.querySelector('[aria-label=Справочник] button:first-child').click()")
  await run(
    "window.collibr.catalog({key:'products',list:Array.from({length:80},(_,i)=>({id:String(i),name:'Позиция '+i,aliases:[]}))})",
  )
  await sleep(250)
  for (const save of [false, true]) {
    await run(
      "(()=>{const btn=document.querySelector('tbody tr:last-child td:last-child button');btn.scrollIntoView();btn.click()})()",
    )
    await sleep(180)
    assert.equal(await run('document.activeElement.name'), 'aliases')
    assert.ok(
      await run(
        "Math.abs(document.querySelector('form').getBoundingClientRect().top-document.querySelector('main').getBoundingClientRect().top)<24",
      ),
    )
    if (save)
      await run("document.activeElement.value='Вариант';document.activeElement.form.requestSubmit()")
    else await run("document.querySelector('form button[type=button]').click()")
    await sleep(300)
    assert.ok(
      await run(
        "document.activeElement.closest('tr')===document.querySelector('tbody tr:last-child') && document.activeElement.getBoundingClientRect().top<innerHeight",
      ),
    )
  }
  assert.match(await run("document.querySelector('tbody tr:last-child').innerText"), /Вариант/)
  console.log('PASS database, editor focus, scrolling, cancel and save')
}

async function checkUnmatched(panel) {
  const run = (script) => panel.webContents.executeJavaScript(script)
  await run(
    "window.collibr.catalog({key:'products',list:[{id:'oval',name:'Авокадо /овальный/',aliases:[]},{id:'round',name:'Авокадо /круглый/',aliases:[]},{id:'max',name:'',aliases:['Авокадо','Авокадо мягкий']}]})",
  )
  await sleep(150)
  assert.equal(await run("document.querySelectorAll('tbody tr').length"), 2)
  await run("document.querySelector('[aria-label=Товары] button:last-child').click()")
  await sleep(120)
  assert.equal(await run("document.querySelectorAll('tbody tr').length"), 1)
  assert.equal(await run("document.querySelectorAll('tbody tr button').length"), 2)
  await run("document.querySelector('tbody button').click()")
  await sleep(120)
  const open = "document.querySelector('form button[popovertarget]').click()"
  const options = "document.querySelectorAll(':popover-open [role=option]')"
  await run(open)
  await sleep(150)
  assert.ok(await run("document.activeElement.matches(':popover-open input')"))
  assert.equal(await run(options + '.length'), 2)
  await panel.webContents.insertText('неттакого')
  await sleep(100)
  assert.equal(await run(options + '.length'), 0)
  assert.ok(await run("document.querySelector(':popover-open').innerText.includes('Ничего не найдено')"))
  await run('document.activeElement.select()')
  await panel.webContents.insertText('ОВАЛ авок')
  await sleep(100)
  assert.equal(await run(options + '.length'), 1)
  assert.equal(await run(options + '[0].innerText'), 'Авокадо /овальный/')
  await run(options + '[0].click()')
  await sleep(120)
  assert.ok(await run("!document.querySelector(':popover-open')"))
  assert.equal(
    await run("document.querySelector('form button[popovertarget]').innerText"),
    'Авокадо /овальный/',
  )
  await run("document.querySelector('form').requestSubmit()")
  await sleep(200)
  assert.equal(await run("document.querySelectorAll('tbody tr').length"), 1)
  const state = await run('window.collibr.snapshot()')
  assert.deepEqual(state.data.products[0].aliases, ['Авокадо'])
  assert.deepEqual(state.data.products[2].aliases, ['Авокадо мягкий'])
  await run("document.querySelector('tbody button').click()")
  await sleep(100)
  const remove =
    "[...document.querySelectorAll('form button')].find(b=>b.textContent==='Удалить несовпадение').click()"
  await run('window.confirm=()=>false;' + remove)
  await sleep(100)
  assert.equal(await run("document.querySelectorAll('tbody tr').length"), 1)
  await run('window.confirm=()=>true;' + remove + ';delete window.confirm')
  await sleep(180)
  const after = await run('window.collibr.snapshot()')
  assert.deepEqual(after.data.products, state.data.products.slice(0, 2))
  assert.equal(await run("document.querySelectorAll('tbody tr').length"), 0)
  console.log('PASS searchable 1C picker, delete cancellation and removing only the unmatched name')
}
