// Fictional seed data for the click prototypes. Amounts are integer minor units (cents).
window.PROTO_SEED = () => {
  const entry = (at, type, amount, comment = '', by = 'Mara Example') => ({ at, type, amount, comment, by });
  const allowance = (month, amount) => entry(`2026-${month}-01T00:00:00+02:00`, 'allowance', amount, '', 'automatic');

  const emma = [
    entry('2026-03-15T10:00:00+01:00', 'opening', 2000),
    allowance('04', 500), entry('2026-04-12T15:20:00+02:00', 'withdrawal', -350, 'Ice cream'),
    allowance('05', 500), entry('2026-05-03T11:00:00+02:00', 'deposit', 1000, 'Flea market'), entry('2026-05-20T16:45:00+02:00', 'withdrawal', -799, 'Comic book'),
    allowance('06', 500), entry('2026-06-08T09:30:00+02:00', 'withdrawal', -250, 'Stickers'), entry('2026-06-21T18:00:00+02:00', 'deposit', 2000, 'Birthday gift from grandma', 'Tom Example'),
    allowance('07', 500), entry('2026-07-14T14:10:00+02:00', 'withdrawal', -1299, 'Swimming goggles'), entry('2026-07-28T10:05:00+02:00', 'withdrawal', -300, 'Cinema snacks'),
    allowance('08', 500), entry('2026-08-09T12:00:00+02:00', 'deposit', 500, 'Helped in the garden', 'Tom Example'), entry('2026-08-22T17:30:00+02:00', 'withdrawal', -450, 'Pencils'),
    allowance('09', 500), entry('2026-09-05T13:15:00+02:00', 'withdrawal', -199, 'Bus ticket'), entry('2026-09-18T15:00:00+02:00', 'deposit', 300, 'Returned bottles'), entry('2026-09-27T11:40:00+02:00', 'withdrawal', -600, 'Board game share'),
    allowance('10', 500), entry('2026-10-04T10:25:00+02:00', 'withdrawal', -150, 'Chewing gum'), entry('2026-10-06T16:00:00+02:00', 'deposit', 200, 'Found coins'), entry('2026-10-08T09:10:00+02:00', 'withdrawal', -277, 'Notebook'), entry('2026-10-09T14:00:00+02:00', 'withdrawal', -1000, 'Savings for bike', 'Tom Example')
  ];

  return {
    accounts: [
      {
        id: 'alex', name: 'Alex', image: '../../assets/images/accounts/bear.png', allowance: { enabled: true, amount: 500 },
        purgeAtUtc: '2026-11-09T11:00:00+01:00', missedAllowanceMonths: [{ month: '2026-10', amount: 500 }],
        history: [entry('2026-09-01T10:00:00+02:00', 'opening', 1000), entry('2026-09-15T10:00:00+02:00', 'deposit', 500, 'Helped in the garden')]
      },
      { id: 'ben', name: 'Ben', image: '../../assets/images/accounts/fox.png', allowance: { enabled: false, amount: 0 }, history: [] },
      { id: 'emma', name: 'Emma', image: '../../assets/images/accounts/rabbit.png', allowance: { enabled: true, amount: 500 }, history: emma },
      {
        id: 'lena', name: 'Charlotte', image: '../../assets/images/accounts/unicorn.png',
        allowance: { enabled: true, amount: 1000 },
        allowanceScheduled: { enabled: true, amount: 1500, effectiveMonth: '2026-11' },
        history: [
          entry('2026-06-29T10:00:00+02:00', 'opening', 117000, 'Savings book'),
          allowance('07', 1000),
          entry('2026-07-03T16:00:00+02:00', 'deposit', 1500, 'Mowed the lawn'),
          entry('2026-07-13T17:00:00+02:00', 'withdrawal', -450, 'Ice cream with friends'),
          entry('2026-07-23T18:00:00+02:00', 'withdrawal', -1200, 'Cinema and popcorn'),
          allowance('08', 1000),
          entry('2026-08-02T19:00:00+02:00', 'deposit', 2500, 'Gift from grandma', 'Tom Example'),
          entry('2026-08-12T16:00:00+02:00', 'withdrawal', -895, 'Bookshop'),
          entry('2026-08-23T17:00:00+02:00', 'withdrawal', -350, 'Bus ticket'),
          allowance('09', 1000),
          entry('2026-09-02T18:00:00+02:00', 'deposit', 1000, 'Flea market'),
          entry('2026-09-12T19:00:00+02:00', 'withdrawal', -2105, 'Sketchbook and pencils'),
          entry('2026-09-22T16:00:00+02:00', 'deposit', 4000, 'Babysitting'),
          allowance('10', 1000)
        ]
      },
      {
        id: 'mia', name: 'Mia', image: '../../assets/images/accounts/koala.png',
        allowance: { enabled: false, amount: 0 },
        history: [
          entry('2026-06-29T10:00:00+02:00', 'opening', 0),
          entry('2026-07-03T16:00:00+02:00', 'deposit', 1000, 'Flea market'),
          entry('2026-08-02T17:00:00+02:00', 'withdrawal', -350, 'Ice cream'),
          entry('2026-09-02T18:00:00+02:00', 'withdrawal', -650, 'Swimming pool')
        ]
      },
      {
        id: 'noah', name: 'Jonas', image: '../../assets/images/accounts/penguin.png',
        allowance: { enabled: true, amount: 500 },
        history: [
          entry('2026-06-29T10:00:00+02:00', 'opening', 0),
          allowance('07', 500),
          entry('2026-07-03T16:00:00+02:00', 'deposit', 2000, 'Helped in the garden'),
          entry('2026-07-12T17:00:00+02:00', 'withdrawal', -500, 'Craft supplies'),
          entry('2026-07-21T18:00:00+02:00', 'withdrawal', -750, 'Pizza after practice'),
          entry('2026-07-30T19:00:00+02:00', 'withdrawal', -750, 'Football'),
          allowance('08', 500),
          entry('2026-08-08T16:00:00+02:00', 'deposit', 1000, 'Flea market'),
          entry('2026-08-18T17:00:00+02:00', 'withdrawal', -350, 'Ice cream'),
          entry('2026-08-27T18:00:00+02:00', 'withdrawal', -650, 'Swimming pool'),
          allowance('09', 500),
          entry('2026-09-05T19:00:00+02:00', 'deposit', 5000, 'Birthday gift from grandma', 'Tom Example'),
          entry('2026-09-14T16:00:00+02:00', 'withdrawal', -6500, 'Bike repair'),
          entry('2026-09-23T17:00:00+02:00', 'withdrawal', -1299, 'Book'),
          allowance('10', 500)
        ]
      },
      {
        id: 'paul', name: 'Luis', image: '../../assets/images/accounts/cat.png',
        allowance: { enabled: true, amount: 250, failedPeriod: '2026-10' },
        history: [
          entry('2026-06-29T10:00:00+02:00', 'opening', 70),
          allowance('07', 250),
          entry('2026-07-03T16:00:00+02:00', 'deposit', 1000, 'Flea market'),
          entry('2026-07-21T17:00:00+02:00', 'withdrawal', -450, 'Ice cream with friends'),
          allowance('08', 250),
          entry('2026-08-08T18:00:00+02:00', 'withdrawal', -1050, 'Model car'),
          entry('2026-08-27T19:00:00+02:00', 'deposit', 500, 'Helped in the garden'),
          allowance('09', 250),
          entry('2026-09-14T16:00:00+02:00', 'withdrawal', -500, 'Craft supplies')
        ]
      }
    ],
    users: [
      { id: 'mara', displayName: 'Mara Example', username: 'mara', image: '../../assets/images/accounts/penguin.png', role: 'Manager', status: 'active' },
      { id: 'tom', displayName: 'Tom Example', username: 'tom', image: '../../assets/images/accounts/cat.png', role: 'Manager', status: 'active' },
      { id: 'emma', displayName: 'Emma', username: 'emma', image: '../../assets/images/accounts/rabbit.png', role: 'Member', status: 'active', accountIds: ['ben', 'emma'] },
      { id: 'noah', displayName: 'Jonas', username: 'jonas', image: '../../assets/images/accounts/penguin.png', role: 'Member', status: 'disabled', accountIds: [] },
      { id: 'lena', displayName: 'Charlotte', username: 'charlotte', image: '../../assets/images/accounts/unicorn.png', role: 'Member', status: 'mustChange', accountIds: ['lena'] }
    ]
  };
};
