// Business details printed on tax invoices and emails.
export const business = {
  name: 'Aidem Media Pty Ltd',
  tradingName: 'Aidem Media',
  abn: '77 610 944 226',
  location: 'Beaconsfield VIC',
  email: 'info@aidemmedia.com.au',
  phone: '0433 416 369',
  website: 'https://www.aidemmedia.com.au',
  // Where the "Privacy policy" link on the order pages goes.
  privacyUrl: 'https://aidem-media-website.pages.dev/privacy',
  // Invoice numbers start after this number (first order is AM-1001).
  firstOrderNo: 1001,
  orderPrefix: 'AM-',
  timeZone: 'Australia/Melbourne',
};

export const orderNo = (n: number | null | undefined) => (n ? business.orderPrefix + n : '');

// Orders brought in from the old Wix site keep their Wix number instead of taking an AM- invoice number.
export const orderLabel = (o: { order_no: number | null | undefined; provider?: string | null; provider_ref?: string | null }) =>
  o.order_no ? orderNo(o.order_no) : o.provider === 'wix' && o.provider_ref ? 'Wix ' + o.provider_ref : '';
