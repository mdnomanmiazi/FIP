// All UI text lives here so a Bangla dictionary (bn) can be added later.
const dict = {
  en: {
    appName: 'Diesel Shop Survey & Orders',
    dashboard: 'Dashboard', shops: 'Shops', map: 'Map', orders: 'Orders', products: 'Products', settings: 'Settings', users: 'Users',
    signIn: 'Sign in', signOut: 'Sign out', email: 'Email', password: 'Password',
    forgot: 'Forgot password?', save: 'Save', saveDraft: 'Save draft', cancel: 'Cancel', delete: 'Delete',
    edit: 'Edit', search: 'Search', yes: 'Yes', no: 'No', back: 'Back', next: 'Next',
    activeOrders: 'Active Orders', completedOrders: 'Completed Orders',
  },
};
let lang = 'en';
export const setLang = (l) => { if (dict[l]) lang = l; };
export const t = (k) => dict[lang]?.[k] ?? dict.en[k] ?? k;
