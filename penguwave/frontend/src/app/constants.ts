/** Every text the app frame shows: the navigation bar and the 404 page (D-131). */
export const APP_TEXT = {
  brand: "PenguWave 🐧",
  nav: {
    events: "Events",
    users: "Users",
    logout: "Logout",
  },
  notFound: {
    title: "404",
    lead: "This penguin got lost at sea 🐧",
    hint: "The page you're looking for doesn't exist or has been moved.",
    back: "← Back to shore",
  },
} as const;
