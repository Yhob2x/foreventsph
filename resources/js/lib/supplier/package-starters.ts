/**
 * Example packages a supplier can start from. No prices, quantities or hours: only the supplier knows those,
 * and an example saved unread must not promise a number.
 */
export type PackageStarter = { name: string; description: string; items: string[] }

const STARTERS: Record<string, PackageStarter[]> = {
  photography: [
    { name: 'Wedding photo coverage', description: 'Photo coverage of your wedding day, from preparations to reception.', items: ['Preparations coverage', 'Ceremony coverage', 'Reception coverage', 'Edited digital photos', 'Online gallery'] },
    { name: 'Party photo coverage', description: 'Photo coverage of your birthday, debut or family celebration.', items: ['Event coverage', 'Family and group photos', 'Edited digital photos', 'Online gallery'] },
    { name: 'Prenup photo session', description: 'A photo session for couples before the wedding.', items: ['Prenup session', 'Help with location and poses', 'Edited digital photos', 'Printed photos'] },
  ],
  videography: [
    { name: 'Wedding video coverage', description: 'Video coverage of your wedding day, edited into a film you can keep.', items: ['Preparations coverage', 'Ceremony coverage', 'Reception coverage', 'Highlights video', 'Full-length video'] },
    { name: 'Same-day edit video', description: 'A short film of your event, shown to your guests on the same day.', items: ['Event coverage', 'Same-day edit video', 'Highlights video', 'Drone shots'] },
  ],
  catering: [
    { name: 'Buffet package', description: 'A buffet for your guests, with setup and service.', items: ['Rice', 'Pork dish', 'Chicken dish', 'Fish dish', 'Vegetables or pancit', 'Dessert', 'Drinks', 'Waiters', 'Buffet setup', 'Tables and chairs', 'Plates and utensils'] },
    { name: 'Packed meals', description: 'Packed meals for meetings, seminars and small gatherings.', items: ['Rice', 'Main dish', 'Side dish', 'Drinks', 'Utensils and napkins', 'Delivery'] },
  ],
  venues: [
    { name: 'Venue rental', description: 'Use of the venue for your event.', items: ['Use of the venue', 'Tables and chairs', 'Air conditioning', 'Parking', 'Venue staff', 'Cleanup'] },
    { name: 'Venue with catering', description: 'The venue and food for your guests in one package.', items: ['Use of the venue', 'Buffet meal', 'Tables and chairs', 'Waiters', 'Basic sound system', 'Parking', 'Cleanup'] },
  ],
  'event-styling-florists': [
    { name: 'Wedding styling', description: 'Styling and flowers for your ceremony and reception.', items: ['Stage backdrop', 'Table centerpieces', 'Entrance decoration', 'Bridal bouquet', 'Entourage flowers', 'Setup and cleanup'] },
    { name: 'Birthday styling', description: 'Decorations made for the theme of your party.', items: ['Themed backdrop', 'Balloon decorations', 'Cake table styling', 'Welcome sign', 'Setup and cleanup'] },
  ],
  'event-coordinators': [
    { name: 'On-the-day coordination', description: 'We run your event on the day, so you can enjoy it with your guests.', items: ['Planning meeting', 'Event timeline', 'Supplier coordination', 'Guest registration', 'Coordinators on the day'] },
    { name: 'Full planning and coordination', description: 'Help from the first plan until the end of your event.', items: ['Planning meetings', 'Budget planning', 'Help choosing suppliers', 'Event timeline', 'Supplier coordination', 'Coordinators on the day'] },
  ],
  'hair-makeup': [
    { name: 'Bridal hair and makeup', description: 'Hair and makeup for the bride on the wedding day.', items: ['Trial makeup', 'Bridal makeup', 'Bridal hairstyling', 'Retouch', 'Travel to your venue'] },
    { name: 'Hair and makeup for events', description: 'Hair and makeup for debuts, graduations, parties and photo sessions.', items: ['Makeup', 'Hairstyling', 'False lashes', 'Retouch', 'Travel to your venue'] },
  ],
  'sounds-lights': [
    { name: 'Sounds and lights setup', description: 'Sound system and lighting for your event, with an operator.', items: ['Sound system', 'Wireless microphones', 'Party lights', 'Sound operator', 'Delivery and setup'] },
    { name: 'Full stage setup', description: 'Stage, sound and lighting for bigger events.', items: ['Sound system', 'Wireless microphones', 'Stage lighting', 'LED wall', 'Stage and truss', 'Technical crew', 'Delivery and setup'] },
  ],
  'hosts-entertainment': [
    { name: 'Event hosting', description: 'A host who keeps your program moving and your guests involved.', items: ['Host or emcee', 'Program planning', 'Games for guests', 'Coordination with your suppliers'] },
    { name: 'Live entertainment', description: 'A live performance for your guests.', items: ['Live performance', 'Song requests', 'Own instruments or equipment', 'Sound check before the event'] },
  ],
  'cakes-desserts': [
    { name: 'Celebration cake', description: 'A cake made for the theme of your event.', items: ['Customized cake', 'Cake topper', 'Choice of flavor', 'Matching cupcakes', 'Delivery'] },
    { name: 'Dessert table', description: 'A styled table of desserts for your guests.', items: ['Assorted desserts', 'Cupcakes', 'Table styling', 'Serving trays', 'Delivery and setup'] },
  ],
  rentals: [
    { name: 'Party rental set', description: 'Tables, chairs and basics for your event.', items: ['Tables', 'Chairs', 'Table covers', 'Tent', 'Delivery and pickup', 'Setup'] },
    { name: 'Photo booth rental', description: 'A photo booth your guests can use during the event.', items: ['Photo booth', 'Printed photos', 'Customized layout', 'Props', 'Booth attendant', 'Digital copies'] },
  ],
  souvenirs: [
    { name: 'Personalized souvenirs', description: 'Giveaways with your names, date or event theme.', items: ['Personalized items', 'Layout design', 'Thank-you tags', 'Individual packaging', 'Delivery'] },
    { name: 'Invitation set', description: 'Printed invitations designed for your event.', items: ['Invitation design', 'Printed invitations', 'Envelopes', 'Digital copy'] },
  ],
  transportation: [
    { name: 'Bridal car', description: 'A decorated car with a driver for the wedding day.', items: ['Car with driver', 'Fuel', 'Flower or ribbon decoration', 'Pickup and drop-off'] },
    { name: 'Guest transport', description: 'A ride for your guests to and from the venue.', items: ['Vehicle with driver', 'Fuel', 'Pickup and drop-off', 'Waiting time at the venue'] },
  ],
}

/** A package for a whole event is an organizer's, whatever its category. */
export function startersFor(category: string, wholeEvent?: string): PackageStarter[] {
  if (!wholeEvent) return STARTERS[category] ?? []
  const event = wholeEvent === 'Other' ? 'event' : wholeEvent.toLowerCase()
  return [{
    name: `Full ${event} package`,
    description: 'We organize the whole event and bring the suppliers, for one price.',
    items: ['Planning and coordination', 'Venue', 'Catering', 'Styling and decorations', 'Photo coverage', 'Video coverage', 'Sounds and lights', 'Host or emcee', 'Hair and makeup', 'Cake', 'Souvenirs'],
  }]
}
