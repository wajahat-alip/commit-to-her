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
  web3formsAccessKey:
    import.meta.env.VITE_WEB3FORMS_KEY || 'PASTE_YOUR_WEB3FORMS_ACCESS_KEY_HERE',
  reactionGifs: {
    catRose: {
      local: '/media/gifs/cat-rose.gif',
      remote: 'https://media1.tenor.com/m/E4auL-XxaaYAAAAd/floreyonce-cat.gif',
    },
    tangledLanterns: {
      local: '/media/gifs/tangled-lanterns.gif',
      remote: 'https://i.gifer.com/53ji.gif',
    },
    kittyPrince: {
      local: '/media/gifs/kitty-prince.gif',
      remote:
        'https://media0.giphy.com/media/v1.Y2lkPTc5MGI3NjExN2V4ZWQ4bGx1MGZqZzY5ZW1yOXdjenZ0YzBleXlkdmRjYnAzMW02MiZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/JdGtne8cU2gY4wXtVM/giphy.gif',
    },
    catFlower: {
      local: '/media/gifs/cat-flower.gif',
      remote: 'https://media.tenor.com/ns27oDL6PPIAAAAM/cats-cat-with-flower.gif',
    },
    kittyFuture: {
      local: '/media/gifs/kitty-future.gif',
      remote:
        'https://media1.giphy.com/media/v1.Y2lkPTc5MGI3NjExemJkcGhkemtkemFxcW13OXozODhnNnU5dDlmZHVsbnVoOHlucXF4OSZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/xT3i17jHZWvhb2SLXG/giphy.gif',
    },
  },
  bookingYears: ['2030', '2031', 'Jab Naseeb Chahe \u2728'],
  bookingMeetups: [
    'Midnight Chai & Long Walk',
    'Karachi Sea View Sunset',
    'Ghanta Ghar se Forever',
    'Apna Custom Plan',
  ],
};
