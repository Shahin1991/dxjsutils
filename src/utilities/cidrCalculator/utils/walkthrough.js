import { calc } from './cidr';

export function cidrSteps(input) {
  const r = calc(input);
  const [ip, prefixText] = input.trim().split('/');
  const prefix = Number(prefixText);
  const free = 32 - prefix;
  const dotted = (n) => n.split('.').map((o) => Number(o).toString(2).padStart(8, '0')).join('.');
  const address = r['IP address'];
  return [
    { title: 'Split it in two', text: `Before the slash is an address. The ${prefix} after it says how many bits, counted from the left, name the network.`, rows: [['Address', ip], ['Network bits', String(prefix)], ['Bits left for devices', String(free)]] },
    { title: 'Write the address in bits', text: 'An address is really 32 bits. The dots split it into four groups of eight, each shown as a number from 0 to 255.', rows: address.split('.').map((o) => [o, Number(o).toString(2).padStart(8, '0')]) },
    { title: 'Make the mask', text: `The mask is ${prefix} ones followed by ${free} zeros. Written as an address, it is ${r['Subnet mask']}.`, value: r['Mask (binary)'] },
    { title: 'Lay the mask over the address', text: 'Keep each address bit where the mask has a 1, and set it to 0 where the mask has a 0. What is left is the network address.', value: `${dotted(address)}   address\n${r['Mask (binary)']}   mask\n${r['Network (binary)']}   network = ${r['Network address']}` },
    prefix >= 31
      ? { title: 'Count the addresses', text: prefix === 32 ? 'No bits are left for devices, so this is exactly one address.' : 'One bit is left, so there are two addresses. On a link between two routers both can be used.', value: `Usable: ${r['Usable hosts']}`, tone: 'ok' }
      : { title: 'Count the addresses', text: `${free} free bits can be set in 2 to the power ${free} ways. The first address names the network and the last reaches every device at once (broadcast), so two are taken away.`, value: `2^${free} = ${r['Total addresses']}, minus 2 = ${r['Usable hosts']} usable\n${r['First usable host']} to ${r['Last usable host']}\nBroadcast: ${r['Broadcast address']}`, tone: 'ok' },
  ];
}
