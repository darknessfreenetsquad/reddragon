'use strict';

const { redDragon } = require('../lib/response-style');

function calculate(expression) {
  const input = expression.replace(/\s+/g, '');
  if (!input || input.length > 120 || !/^[0-9.+\-*/%()^]+$/.test(input)) {
    throw new Error('Use numbers and + - * / % ^ parentheses only.');
  }
  let pos = 0;
  function number() {
    if (input[pos] === '+') { pos++; return number(); }
    if (input[pos] === '-') { pos++; return -number(); }
    if (input[pos] === '(') {
      pos++;
      const value = addSub();
      if (input[pos] !== ')') throw new Error('Missing closing parenthesis.');
      pos++;
      return value;
    }
    const start = pos;
    while (/[0-9.]/.test(input[pos] || '') && pos < input.length) pos++;
    if (start === pos) throw new Error('Invalid expression.');
    const raw = input.slice(start, pos);
    if ((raw.match(/\./g) || []).length > 1) throw new Error('Invalid number.');
    return Number(raw);
  }
  function power() {
    let left = number();
    if (input[pos] === '^') { pos++; left = Math.pow(left, power()); }
    return left;
  }
  function multiply() {
    let value = power();
    while (['*', '/', '%'].includes(input[pos])) {
      const op = input[pos++];
      const right = power();
      if ((op === '/' || op === '%') && right === 0) throw new Error('Cannot divide by zero.');
      value = op === '*' ? value * right : op === '/' ? value / right : value % right;
    }
    return value;
  }
  function addSub() {
    let value = multiply();
    while (input[pos] === '+' || input[pos] === '-') {
      const op = input[pos++];
      const right = multiply();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }
  const result = addSub();
  if (pos !== input.length || !Number.isFinite(result)) throw new Error('Invalid expression or result.');
  return Number(result.toPrecision(12)).toString();
}

module.exports = {
  commands: ['calc', 'calculator'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const expression = args.join(' ').trim();
    if (!expression) {
      await socket.sendMessage(from, { text: redDragon('CALCULATOR', ['Usage: .calc <expression>', 'Example: .calc (25 + 5) * 3 / 2'], footer) }, { quoted: msg });
      return;
    }
    try {
      const result = calculate(expression);
      await socket.sendMessage(from, { text: redDragon('CALCULATOR', [expression + ' =', result], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('CALCULATOR ERROR', [error.message], footer) }, { quoted: msg });
    }
  }
};

module.exports.calculate = calculate;