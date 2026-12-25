const calls = [];

export default {
  name: 'fixtureThing',
  calls,
  execute(...args) {
    calls.push(args);
  },
};
