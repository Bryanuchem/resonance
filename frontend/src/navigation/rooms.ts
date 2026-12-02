export const listeningRoom = {
    path: "/",
    name: "Listening Room",
    symbol: "◉",
    description: "Now playing from Spotify or the built-in demo.",
};

export const timeCapsule = {
    path: "/time-capsule",
    name: "Time Capsule",
    symbol: "◷",
    description: "Explore your listening history, rediscover old favourites, and see how your taste changes over time.",
};

const [playlistStudio, musicUniverse, arcade] = [
    {
        path: "/playlist-studio",
        name: "Playlist Studio",
        symbol: "≡",
        description: "Draft, sequence, and refine playlists before publishing them.",
    },
    {
        path: "/music-universe",
        name: "Music Universe",
        symbol: "✧",
        description: "Follow the relationships between artists, recordings, releases, and collaborators.",
    },
    {
        path: "/arcade",
        name: "Arcade",
        symbol: "◇",
        description: "A local music game room for friends, built around trivia and listening challenges.",
    },
] as const;

export const observatory = {
    path: "/observatory",
    name: "Observatory",
    symbol: "⌁",
    description: "Compare historical music statistics and see where each metric comes from.",
};

export const futureRooms = [playlistStudio, musicUniverse, arcade];
export const rooms = [listeningRoom, timeCapsule, playlistStudio, musicUniverse, observatory, arcade];
