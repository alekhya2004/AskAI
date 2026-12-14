// Local example. No model request is made to open this.
export const calculator = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Calculator</title>
<style>
* { box-sizing: border-box }
body { margin: 0; padding: 18px; display: grid; place-items: center;
  min-height: 100vh; background: #e1e4f9; font: 16px system-ui }
main { width: min(100%, 322px); background: #191a2c; color: #fff;
  border-radius: 28px; padding: 22px; box-shadow: 0 16px 45px #23254538 }
header { display:flex; align-items:center; gap:8px; font-weight:600; color:#d6d9ff }
header::before { content:""; width:10px; height:10px; border-radius:50%; background:#b5ffdf }
small, output { display: block; text-align: right; overflow-wrap: anywhere }
small { color: #b9bdcd; margin-top: 16px; min-height: 19px }
output { font-size: 36px; font-weight: 500; margin-bottom: 16px }
section { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px }
button { min-height: 48px; background: #2d3049; font: 500 18px system-ui;
  color: #fff; border: 0; border-radius: 14px; cursor: pointer }
button:hover { filter: brightness(1.22) }
button:active { transform: scale(.94) }
.math { background: #6254cf }
.reset { color: #b5ffdf }
.wide { grid-column: span 2 }
</style>
</head>
<body>
<main>
  <header>Calculator</header>
  <small id="previous">Ready</small>
  <output id="display">0</output>
  <section id="keys"></section>
</main>
<script>
const display = document.querySelector('#display')
const previous = document.querySelector('#previous')
const keys = document.querySelector('#keys')
let left = null, op = '', fresh = true
function press(key) {
  if (key === 'AC') {
    display.value = '0'
    previous.textContent = 'Ready'
    left = null
    op = ''
    fresh = true
  } else if (key === 'Del') {
    if (!fresh) display.value = display.value.slice(0, -1) || '0'
  } else if ('0123456789.'.includes(key)) {
    let value = fresh ? '0' : display.value
    if (key === '.' && value.includes('.')) return
    if (value.length < 12) display.value = value === '0' && key !== '.' ? key : value + key
    fresh = false
  } else {
    const right = Number(display.value)
    if (!Number.isFinite(right)) return
    if (op && (!fresh || key === '=')) {
      const result = {'+': left + right, '-': left - right,
        '*': left * right, '/': left / right}[op]
      previous.textContent = left + ' ' + op + ' ' + right + ' ='
      display.value = Number.isFinite(result) ? String(Number(result.toPrecision(12))) : 'Error'
      console.log(previous.textContent, display.value)
      op = ''
      fresh = true
      if (!Number.isFinite(result)) return
    }
    if (key !== '=') {
      left = Number(display.value)
      op = key
      previous.textContent = left + ' ' + op
      fresh = true
    }
  }
}
for (const key of ['AC','Del','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','=']) {
  const button = document.createElement('button')
  button.textContent = key
  if ('+-*/='.includes(key)) button.classList.add('math')
  if (key === 'AC' || key === 'Del') button.classList.add('reset')
  if (key === '0' || key === 'AC') button.classList.add('wide')
  button.onclick = () => press(key)
  keys.append(button)
}
</script>
</body>
</html>`

