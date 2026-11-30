(() => {
  const exprEl = document.getElementById('expr');
  const resultEl = document.getElementById('result');
  const SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  let current = '0';   // 현재 입력 중인 숫자
  let prev = null;     // 이전 숫자
  let op = null;       // 선택된 연산자
  let fresh = false;   // 직전에 = 를 눌렀는지

  function calc(a, b, o) {
    a = parseFloat(a); b = parseFloat(b);
    let r;
    switch (o) {
      case '+': r = a + b; break;
      case '-': r = a - b; break;
      case '*': r = a * b; break;
      case '/': if (b === 0) return 'Error'; r = a / b; break;
      default: return String(b);
    }
    return String(parseFloat(r.toPrecision(12)));
  }

  function render() {
    resultEl.textContent = current;
    exprEl.textContent = op ? `${prev} ${SYMBOL[op]}` : '';
  }

  function inputNum(n) {
    if (current === 'Error' || fresh) { current = '0'; fresh = false; }
    current = current === '0' ? n : current + n;
  }

  function inputDot() {
    if (current === 'Error' || fresh) { current = '0'; fresh = false; }
    if (!current.includes('.')) current += '.';
  }

  function setOp(o) {
    if (current === 'Error') return;
    if (op && !fresh) { current = calc(prev, current, op); }
    prev = current; op = o; fresh = false; current = '0';
    if (prev === 'Error') { prev = null; op = null; current = 'Error'; }
  }

  function equals() {
    if (!op) return;
    current = calc(prev, current, op);
    prev = null; op = null; fresh = true;
  }

  function act(action, btn) {
    switch (action) {
      case 'clear': current = '0'; prev = null; op = null; fresh = false; break;
      case 'back': current = current.length > 1 && current !== 'Error' ? current.slice(0, -1) : '0'; break;
      case 'percent': if (current !== 'Error') current = String(parseFloat(current) / 100); break;
      case 'dot': inputDot(); break;
      case 'op': setOp(btn.dataset.op); break;
      case 'equals': equals(); break;
    }
  }

  document.querySelector('.keys').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.num !== undefined) inputNum(btn.dataset.num);
    else act(btn.dataset.action, btn);
    render();
  });

  // 키보드 지원
  document.addEventListener('keydown', (e) => {
    const k = e.key;
    if (/^[0-9]$/.test(k)) inputNum(k);
    else if (k === '.') inputDot();
    else if ('+-*/'.includes(k)) setOp(k);
    else if (k === 'Enter' || k === '=') { e.preventDefault(); equals(); }
    else if (k === 'Backspace') act('back');
    else if (k === 'Escape') act('clear');
    else if (k === '%') act('percent');
    else return;
    render();
  });

  render();
})();
