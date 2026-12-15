const { buildMenuTemplate } = require('../../public/appMenu');

const flat = (template) => template.flatMap((m) => m.submenu || []);

test('menu items send their command to the page', () => {
  const send = jest.fn();
  const items = flat(buildMenuTemplate({ send }));
  items.find((i) => i.label === 'Back up my data').click();
  items.find((i) => i.label === 'Search tools…').click();
  expect(send.mock.calls).toEqual([['backup'], ['palette']]);
});

test('shortcuts the page handles itself are shown but not registered twice', () => {
  const items = flat(buildMenuTemplate({}));
  for (const label of ['Search tools…', 'Help for this tool']) {
    expect(items.find((i) => i.label === label).registerAccelerator).toBe(false);
  }
  expect(items.filter((i) => i.role === 'paste').every((i) => i.registerAccelerator === false)).toBe(true);
});

test('dev tools only appear in development, and the app menu only on macOS', () => {
  expect(flat(buildMenuTemplate({ isDev: false })).some((i) => i.role === 'toggleDevTools')).toBe(false);
  expect(flat(buildMenuTemplate({ isDev: true })).some((i) => i.role === 'toggleDevTools')).toBe(true);
  expect(buildMenuTemplate({ isMac: false }).some((m) => m.role === 'appMenu')).toBe(false);
  expect(buildMenuTemplate({ isMac: true })[0].role).toBe('appMenu');
});
