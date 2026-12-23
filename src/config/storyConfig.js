export const STORY_STAGES = ['flight', 'heart', 'rose', 'letter', 'booking', 'finale'];

export const STORY_CONFIG = {
  senderName: 'Wajahat',
  receiverName: 'Dilawaiz',
  fromCity: 'Karachi',
  fromCode: 'KHI',
  toCity: 'Faisalabad',
  toCode: 'LYP',
  distanceKm: 1135,
  karachiCoords: {
    lat: 24.8607,
    lon: 67.0011,
  },
  faisalabadCoords: {
    lat: 31.4504,
    lon: 73.135,
  },
  flightDurationSec: 9.5,
  touchdownSec: 8.6,
  distanceCountdownEndSec: 8.6,
  handoffTimeSec: 9.15,
  textures: {
    earthNight: '/textures/earth-night.jpg',
    earthTopology: '/textures/earth-topology.png',
    earthWater: '/textures/earth-water.png',
  },
  media: {
    videoMp4: '/media/flight_intro.mp4',
    videoWebm: '/media/flight_intro.webm',
    posterWebp: '/media/flight_poster.webp',
    bgMusic: '/audio/bg-music.mp3',
  },
  captions: [
    {
      id: 'c1',
      start: 0.3,
      end: 2.4,
      text: 'leaving Karachi\u2026',
    },
    {
      id: 'c2',
      start: 2.6,
      end: 5.2,
      text: 'crossing 1,135 km of night lights & distance\u2026',
    },
    {
      id: 'c3',
      start: 5.4,
      end: 7.4,
      text: 'finding my way to you\u2026',
    },
    {
      id: 'c4',
      start: 7.6,
      end: 8.9,
      text: 'arrived in Faisalabad.',
    },
  ],
};
