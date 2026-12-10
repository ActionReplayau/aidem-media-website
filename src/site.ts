// Everything you are likely to change lives in this one file.

export const site = {
  name: 'Aidem Media',
  phone: '0433 416 369',
  phoneHref: 'tel:+61433416369',
  email: 'info@aidemmedia.com.au',
  location: 'Beaconsfield VIC',
  abn: '77 610 944 226',

  // Parents order here (the concert ordering system).
  // When the new ordering system is ready, change this one line.
  orderUrl: 'https://orders.aidemmedia.com.au',

  actionReplayUrl: 'https://actionreplay.com.au',

  // While this is true, wording still waiting on Matt is highlighted in yellow.
  // Set it to false once all placeholder text has been replaced.
  showPlaceholders: false,
};

export const services = [
  { slug: 'school-concerts', name: 'School concerts', image: 'school-concerts.jpg',
    alt: 'An audience watching students perform on a brightly lit school concert stage',
    blurb: "Your whole concert filmed from start to finish, with easy online ordering for parents." },
  { slug: 'graduations', name: 'Graduations', image: 'graduations.jpg',
    alt: 'A graduation night on a school stage, filmed from the back of the theatre',
    blurb: "Every student's moment on stage, captured and ready to share with families." },
  { slug: 'dance-concerts', name: 'Dance concerts', image: 'dance-concerts.jpg',
    alt: 'Dancers performing under stage spotlights',
    blurb: "Full-length recordings of your dance school's end-of-year show." },
  { slug: 'corporate', name: 'Corporate events', image: 'corporate.jpg',
    alt: 'Two professional cameras on tripods set up to film a presentation in a conference room',
    blurb: 'Conferences, presentations and functions, filmed and delivered privately.' },
  { slug: 'funerals', name: 'Funerals', image: 'funerals.jpg',
    alt: 'Flowers resting on a polished timber coffin at a graveside service',
    blurb: "Quiet, respectful filming of a service, so family who can't attend can watch." },
];

// Genuine Google reviews, quoted word for word. Do not edit the wording.
export const testimonial = {
  quote: 'Absolutely amazing work! The communication was second to none, and the quality of there work is next level. Definitely recommend their service.',
  name: 'bozlotoz',
  source: 'Google review',
};

// More genuine Google reviews for the About us page, word for word.
// Eldrige Joseph's review is trimmed to its second paragraph (marked with …); the wording is unchanged.
// From the old Wix site (Matt supplied, 10 Dec 2026). Word for word.
export const featuredReview = {
  quote: "I am so impressed with the quality of the school musical DVD and USB that were created by Matt and his Aidem Media team! The filming and editing were excellent, and the finished product captured the energy and excitement of the live performance perfectly. I especially appreciate the attention to detail and the personalised touches that were added to make the DVD and USB feel like a special keepsake for the students and their families. Matt clearly cares about his work and takes pride in delivering a quality product. I would highly recommend this company to anyone looking for professional filming and editing services!",
  name: 'Kylie Spalding',
  source: 'Leading Teacher Operations and Student Voice (Studio)',
};

export const googleReviewsUrl = 'https://maps.google.com/?cid=14832241517889344634';
export const googleRating = { score: '5.0', count: 8 };
export const reviews = [
  testimonial,
  { quote: "Absolute lifesavers! Aidem Media was everything from helpful to friendly and successfully recovered very important photos of my wedding that were stuck on a CD. The pricing was more than fair and for these reasons I highly recommend Aidem Media for any and all issues you have with data recovery.",
    name: 'Justin Egginton', source: 'Google review' },
  { quote: "… Matt, thanks so much for the amazing job you did converting my VHS. It was recorded about 25 years ago. The clarity and color of your video file far exceeded my expectations. Great Job. Friendly service. Amazing results.",
    name: 'Eldrige Joseph', source: 'Google review' },
];
