// The demonstration page at /demo, for testing and for showing funeral directors.
// Everything here is fictional: the person, the funeral home, the photograph (an illustration),
// the message and the video.
import type { Branding, Home, Service, State } from './db';
import { addDays, todayMelb } from './util';

export function demoService(state: State, branding: Branding): Service {
  const today = todayMelb();
  // Keep the dates believable for whichever stage is being shown.
  const day = state === 'upcoming' ? addDays(today, 2) : state === 'replay' ? addDays(today, -1) : today;
  const file = { provider: 'file', file: '/demo/demo-recording.mp4' };
  return {
    id: 0,
    token: 'demo',
    name: 'Eleanor Rose Whitcombe',
    born: '1938-05-03',
    passed: addDays(day, -9),
    service_date: day,
    service_time: '11:00',
    venue: 'The Willow Chapel (example venue)',
    director: '',
    message: 'Thank you for joining us to celebrate Mum’s life, wherever you are watching from today.\n\nShe loved her garden, a good cup of tea and a long chat, and she would be so happy to know that so many of you are here with us.',
    photo_type: null,
    photo_data: null,
    live_video: JSON.stringify(file),
    replay_video: JSON.stringify(file),
    allow_download: 1,
    download_url: '/demo/demo-recording.mp4',
    password_hash: null,
    password_version: 0,
    expires: addDays(day, 90),
    status: state,
    auto_live: 0,
    paused: 0,
    home_id: -1,
    branding,
    notice: '',
    views: 0,
    created_at: '',
    updated_at: '',
  };
}

export const DEMO_HOME: Home = {
  id: -1,
  name: 'Example Funeral Home',
  logo_type: null,
  logo_data: null,
  contact_name: '',
  phone: '',
  email: '',
  address: '',
  website: '',
  branding: 'cobrand',
  created_at: '',
  updated_at: '',
};

export const DEMO_PHOTO = '/demo/memorial-illustration.svg';
export const DEMO_PASSWORD = 'demo';
