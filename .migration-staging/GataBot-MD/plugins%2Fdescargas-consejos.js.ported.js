'use strict';

const { redDragon } = require('../lib/response-style');

// English translations of the source plugin's bundled motivational sayings.
// The original phrase2 branch fetched a separate remote JSON list and passed
// it through a translation package; this port uses the bundled pool instead.
const motivationalQuotes = [
  'Do not just talk; act. Do not just say it; show it. Do not just promise; prove it.',
  'Never stop doing your best just because someone does not give you credit.',
  'Work while others sleep, learn while they celebrate, save while they spend, and live the dream they only imagine.',
  'The key to success is focusing your conscious mind on what you want, not what you fear.',
  'Do not be afraid of failure. Be afraid of being in the same place next year as you are today.',
  'If we keep doing what we have always done, we will keep getting what we have always gotten.',
  'If you cannot handle stress, you will not be able to manage success.',
  'Be stubborn about your goals and flexible about your methods.',
  'Hard work beats talent when talent does not work hard.',
  'Life is not about waiting for the storm to pass; it is about learning to dance in the rain.',
  'If the plan is not working, change the plan, not the goal.',
  'Do not fear that your life will end; fear that it may never truly begin.',
  'A truly great person makes everyone around them feel great.',
  'Experience is a tough teacher: it gives the test first and the lesson afterward.',
  'Knowing how much you still need to learn is the beginning of learning how to live.',
  'Success is not final, and failure is not fatal. What matters is the courage to continue.',
  'It is better to fail at being original than to succeed by imitation.',
  'Dare to dream, and more importantly, dare to take action toward your dreams.',
  'Set your goals high and do not stop until you reach them.',
  'Build success from failure. Discouragement and failure are two sure stepping stones to success.',
  'Genius is one percent inspiration and ninety-nine percent perspiration.',
  'Success is where preparation and opportunity meet.',
  'Persistence can fail nineteen times and succeed on the twentieth attempt.',
  'The road to success and the road to failure are almost exactly the same.',
  'Success usually comes to those who are too busy looking for it.',
  'Do not put off until tomorrow what you can do today.',
  'Twenty years from now, you may regret the things you did not do more than the things you did.',
  'Do not spend your time pounding on a wall, hoping to turn it into a door.',
  'Opportunity is like sunrise: wait too long and you may miss it.',
  'Life is ten percent what happens to you and ninety percent how you respond to it.',
  'There are three ways to reach the highest level of success: be kind, be kind, and be kind.',
  'Time is more valuable than money. You can earn more money, but you cannot get more time.',
  'Setting goals is the secret to an exciting future.',
  'When we try to become better, everything around us gets better too.',
  'Growth begins when we start accepting our own weaknesses.',
  'Never give up while you are still able to try. It is not over until you stop trying.',
  'Willpower is a key to success: successful people keep working through apathy, doubt, and fear.',
  'Successful people first learn to see failure as a positive signal on the path to success.',
  'A defining trait of successful people is that they keep trying to learn new things.',
  'Success is getting what you want; happiness is wanting what you have.',
  'A pessimist sees difficulty in every opportunity. An optimist sees opportunity in every difficulty.',
  'Doubt kills more dreams than failure ever will.',
  'Do what you need to do until you can do what you want to do.',
  'Optimism is one of the qualities most closely associated with success and happiness.',
  'The greatest reward for hard work is not what you earn, but how much you grow.',
  'The best way to begin is to stop talking and start doing.',
  'Failure will not overtake you if your determination to succeed is strong enough.'
];

module.exports = {
  commands: ['consejo', 'advice', 'frase2', 'phrase2'],

  async run(ctx) {
    const { socket, from, msg, command, footer } = ctx;
    const isPhrase = command === 'frase2' || command === 'phrase2';
    const quote = motivationalQuotes[Math.floor(Math.random() * motivationalQuotes.length)];
    const title = isPhrase ? 'MOTIVATIONAL PHRASE' : 'DAILY ADVICE';

    await socket.sendMessage(from, {
      text: redDragon(title, [quote], footer)
    }, { quoted: msg });
  }
};
