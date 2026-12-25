const calls = [];

module.exports = {
  name: 'fixtureThing',
  calls,
  execute(...args) {
    calls.push(args);
  },
};
