const calls = [];

export default {
  name: 'fixtureOnce',
  once: true,
  calls,
  execute(...args) {
    calls.push(args);
  },
};
