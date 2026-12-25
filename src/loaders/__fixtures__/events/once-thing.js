const calls = [];

module.exports = {
  name: 'fixtureOnce',
  once: true,
  calls,
  execute(...args) {
    calls.push(args);
  },
};
