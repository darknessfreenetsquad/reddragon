'use strict';

// Safe arithmetic parser for the integer-only expression syntax accepted by the source plugin.
function evaluateExpression(input) {
  if (input.length > 256) throw new Error('Expression is too long.');

  const tokens = [];
  for (let index = 0; index < input.length;) {
    const char = input[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (/[0-9]/.test(char)) {
      let end = index + 1;
      while (end < input.length && /[0-9]/.test(input[end])) end += 1;
      tokens.push({ type: 'number', value: Number(input.slice(index, end)) });
      index = end;
    } else if (/[a-z]/i.test(char) || char === 'π') {
      let end = index + 1;
      if (/[a-z]/i.test(char)) {
        while (end < input.length && /[a-z]/i.test(input[end])) end += 1;
      }
      const word = input.slice(index, end).toLowerCase();
      if (word === 'pi' || word === 'π') tokens.push({ type: 'constant', value: Math.PI });
      else if (word === 'e') tokens.push({ type: 'constant', value: Math.E });
      else throw new Error('Only numbers, pi, e, and arithmetic symbols are allowed.');
      index = end;
    } else {
      const operator = char === '×' ? '*' : char === '÷' ? '/' : char;
      if (!/[()+\-*/]/.test(operator)) {
        throw new Error('Only numbers, pi, e, and arithmetic symbols are allowed.');
      }
      tokens.push({ type: operator === '(' || operator === ')' ? 'paren' : 'operator', value: operator });
      index += 1;
    }

    if (tokens.length > 128) throw new Error('Expression has too many parts.');
  }

  let position = 0;
  let nesting = 0;
  const peek = () => tokens[position];
  const consume = () => tokens[position++];

  function parsePrimary() {
    const token = consume();
    if (!token) throw new Error('Incomplete expression.');
    if (token.type === 'number' || token.type === 'constant') return token.value;
    if (token.value === '(') {
      nesting += 1;
      if (nesting > 32) throw new Error('Expression is nested too deeply.');
      const value = parseAdditive();
      if (!peek() || consume().value !== ')') throw new Error('Missing closing parenthesis.');
      nesting -= 1;
      return value;
    }
    throw new Error('Expected a number or parenthesized expression.');
  }

  function parseUnary() {
    if (peek() && (peek().value === '+' || peek().value === '-')) {
      const operator = consume().value;
      const value = parseUnary();
      return operator === '-' ? -value : value;
    }
    return parsePrimary();
  }

  function parseMultiplicative() {
    let value = parseUnary();
    while (peek() && (peek().value === '*' || peek().value === '/')) {
      const operator = consume().value;
      const right = parseUnary();
      value = operator === '*' ? value * right : value / right;
    }
    return value;
  }

  function parseAdditive() {
    let value = parseMultiplicative();
    while (peek() && (peek().value === '+' || peek().value === '-')) {
      const operator = consume().value;
      const right = parseMultiplicative();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  }

  if (tokens.length === 0) throw new Error('Enter a mathematical expression to calculate.');
  const result = parseAdditive();
  if (position !== tokens.length) throw new Error('Check the expression syntax.');
  if (!Number.isFinite(result)) throw new Error('The result is not a finite number.');
  return result;
}

module.exports = {
  commands: ['calc', 'calculate', 'calculator', 'kalk', 'kalkulator'],

  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const expression = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    let text;

    try {
      const result = evaluateExpression(expression);
      text = `*Calculator*\n${expression} = ${result}`;
    } catch (error) {
      text = `*Calculator*\n${error.message}\nUsage: send an expression such as 2 + 3 × (4 - 1).`;
    }

    if (footer) text += `\n\n${footer}`;
    await socket.sendMessage(from, { text }, msg ? { quoted: msg } : undefined);
  },
};
