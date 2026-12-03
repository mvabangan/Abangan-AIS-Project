export interface FaqItem {
  id: string;
  topic: string;
  question: string;
  answer: string;
}

export const ZARD_FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-record-chat',
    topic: 'Transactions',
    question: 'How do I record sales, expenses, or quick entries in chat?',
    answer:
      'Use Record Transaction to pick Money In (Income) or Money Out (Expense), or type a short phrase directly in Chat with Zard like "1000 sales", "500 supplies", or "250 gas". Zard shows one Confirm Transaction card at a time so you can verify the category and save or cancel before starting another entry.',
  },
  {
    id: 'faq-categories-undo',
    topic: 'Categories & Logs',
    question: 'Can I customize categories or undo a deleted transaction?',
    answer:
      'Yes. Click Manage Categories inside Record Transaction and filter by All, Money In, or Money Out to add custom categories and chat keywords. Both the Dashboard and Recent Transactions logs display 5 entries per page, and deleting an entry gives you a 15-second Undo button.',
  },
  {
    id: 'faq-daily-weekly',
    topic: 'Dashboard, Calendar & Bills',
    question: 'How do All-Time, Daily, Weekly, Notes, and Calendar Reminders work?',
    answer:
      'All-Time (the default view) adds up every transaction from the start up to your selected calendar date. Daily filters strictly to that single date, and Weekly shows the 7-day window for that period. Click any calendar date to save a Daily Note or schedule one-time or recurring bill reminders (weekly, monthly, or specific days like the 15th & 30th)—bills due soon or overdue alert you right on the Dashboard with quick Mark Paid and Log as Expense buttons.',
  },
  {
    id: 'faq-loans',
    topic: 'Loans',
    question: 'How do loans, payment schedules, and Loan Payment History work?',
    answer:
      'In My Loans, add a loan with its remaining balance, payment amount, Daily/Weekly/Monthly frequency, and term in months. Use Schedule to inspect upcoming or paid installments, Pay Loan (or Loan Payment in Record/Chat) to log repayments, and Check If a New Loan Fits to test affordability. Current Loans and Loan Payment History show 5 rows per page—if a loan is deleted, past repayments stay in history marked (Loan removed).',
  },
  {
    id: 'faq-savings',
    topic: 'Savings',
    question: 'How do Savings Deposits, Withdrawals, and Purchases from Savings work?',
    answer:
      'Open Savings to create up to 10 goals. Savings Deposit (Money Out) sets cash aside from your available Money Left Over into a goal (you cannot deposit more than your current Money Left Over). You can withdraw from a goal anytime—whether 100% reached or in progress—up to its saved balance by choosing either Return to Money Left Over (Money In, adds cash back to your store) or Spend / Purchase Using Savings (deducts from the goal only without changing Money Left Over). Goals with a balance above zero must be withdrawn to zero before deleting.',
  },
  {
    id: 'faq-pet',
    topic: 'Zard Pet',
    question: 'How do I earn Zard Pet points and unlock items?',
    answer:
      'Click Check In in the top bar or inside Chat with Zard once per day to earn +10 pts and grow your daily streak. Reaching every 7-day streak awards a +50 pts milestone bonus (missing a day resets the streak to 1). Spend points in the Zard Pet Mini-Shop on accessories and backdrops, or toggle Zard on your brand logo and chat bubble.',
  },
  {
    id: 'faq-settings',
    topic: 'Store Settings',
    question: 'Where do I change my store name, currency, Light/Dark theme, or reset?',
    answer:
      'Open Store Settings from the sidebar (or bottom bar on mobile) to update your Store Name, Currency, and Light or Dark appearance. If you want a completely fresh start, use Delete Account at the bottom of Store Settings to clear all stored data and return to the Welcome setup screen.',
  },
];
