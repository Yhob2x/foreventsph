/**
 * What the package form suggests per supplier category (WP-9.17). To support a new category, add an entry under its
 * slug; the form needs no change, and a category without an entry gets GENERIC.
 *
 * No prices, hours or numbers: only the supplier knows those, and an example saved unread must not promise one.
 * These are suggestions only. A saved package never points back to its template.
 */
export type PackageTemplate = {
  /** On the button. */
  label: string
  name: string
  description: string
  inclusions: string[]
  priceUnit?: 'per_event' | 'per_hour' | 'per_day' | 'per_head' | 'per_item' | 'per_set' | 'per_trip'
}
export type PackageSuggestions = {
  /** A description that fits any package of the category. */
  description: string
  templates: PackageTemplate[]
  /** More inclusions to tap, on top of those in the templates. */
  inclusions?: string[]
  exclusions: string[]
  /** Placeholders of the optional details. */
  examples: { extraCharges: string; duration: string; turnaround: string; terms: string }
}

const TERMS = 'For example: a down payment keeps your date. Tell us early if the date changes.'

const GENERIC: PackageSuggestions = {
  description: 'Our service for your event, arranged to fit what you need.',
  templates: [],
  inclusions: ['Planning meeting', 'Delivery', 'Setup', 'Staff on the day', 'Cleanup'],
  exclusions: ['Travel outside the city', 'Venue fees', 'Overtime'],
  examples: { extraCharges: 'For example: travel outside the city', duration: 'For example: 4 hours', turnaround: 'For example: ready 1 day before the event', terms: TERMS },
}

const SUGGESTIONS: Record<string, PackageSuggestions> = {
  photography: {
    description: 'Professional photography coverage for your special event, capturing important moments and memories.',
    templates: [
      { label: 'Basic Coverage', name: 'Basic photo coverage', description: 'A photographer for the main part of your event, with edited photos you can share.', inclusions: ['Photographer', 'Event coverage', 'Edited photos', 'Digital gallery'], priceUnit: 'per_event' },
      { label: 'Full-Day Coverage', name: 'Full-day photo coverage', description: 'Photo coverage of your whole event day, from preparations to the end of the program.', inclusions: ['Photographer', 'Preparations coverage', 'Ceremony coverage', 'Reception coverage', 'Edited photos', 'Digital gallery'], priceUnit: 'per_event' },
      { label: 'Premium Coverage', name: 'Premium photo coverage', description: 'Full coverage of your event with a second photographer, a photo session before the event and printed photos.', inclusions: ['Photographer', 'Second photographer', 'Photo session before the event', 'Full-day coverage', 'Edited photos', 'Digital gallery', 'Printed photos'], priceUnit: 'per_event' },
    ],
    inclusions: ['Photo album', 'Drone photos'],
    exclusions: ['Travel outside the city', 'Printed photos', 'Photo album', 'Overtime'],
    examples: { extraCharges: 'For example: each extra hour of coverage', duration: 'For example: 6 hours of coverage', turnaround: 'For example: edited photos in 3 weeks', terms: TERMS },
  },
  videography: {
    description: 'Video coverage of your event, edited into a film you can keep and share.',
    templates: [
      { label: 'Basic Video', name: 'Basic video coverage', description: 'A videographer for the main part of your event, with one edited video.', inclusions: ['Videographer', 'Event coverage', 'Edited video', 'Digital copy'], priceUnit: 'per_event' },
      { label: 'Cinematic Coverage', name: 'Cinematic video coverage', description: 'Your event told as a short film, with music and color editing.', inclusions: ['Videographer', 'Full event coverage', 'Highlights video', 'Drone shots', 'Digital copy'], priceUnit: 'per_event' },
      { label: 'Full Wedding Film', name: 'Full wedding film', description: 'Your wedding day on film, from preparations to reception.', inclusions: ['Preparations coverage', 'Ceremony coverage', 'Reception coverage', 'Highlights video', 'Full-length video', 'Digital copy'], priceUnit: 'per_event' },
    ],
    inclusions: ['Same-day edit video', 'Second videographer', 'Livestream'],
    exclusions: ['Travel outside the city', 'Drone shots', 'Same-day edit video', 'Overtime'],
    examples: { extraCharges: 'For example: same-day edit video', duration: 'For example: 8 hours of coverage', turnaround: 'For example: final video in 6 weeks', terms: TERMS },
  },
  catering: {
    description: 'Food and beverage services prepared and served for your event, with customizable menu selections.',
    templates: [
      { label: 'Basic Catering', name: 'Basic catering', description: 'A simple menu for small gatherings, prepared and brought to your event.', inclusions: ['Rice', 'Main dish', 'Side dish', 'Drinks', 'Delivery'], priceUnit: 'per_head' },
      { label: 'Standard Buffet', name: 'Standard buffet', description: 'A buffet for your guests, with setup and serving staff.', inclusions: ['Rice', 'Pork dish', 'Chicken dish', 'Fish dish', 'Vegetables or pancit', 'Dessert', 'Drinks', 'Serving staff', 'Buffet setup', 'Plates and utensils'], priceUnit: 'per_head' },
      { label: 'Premium Catering', name: 'Premium catering', description: 'A full menu with table setup and staff who serve your guests from start to end.', inclusions: ['Appetizer', 'Soup', 'Rice', 'Beef dish', 'Chicken dish', 'Fish dish', 'Vegetables', 'Dessert', 'Drinks', 'Serving staff', 'Styled buffet', 'Tables and chairs', 'Plates and utensils', 'Cleanup'], priceUnit: 'per_head' },
    ],
    inclusions: ['Lechon', 'Grazing table'],
    exclusions: ['Venue fees', 'Corkage', 'Travel outside the city', 'Tables and chairs'],
    examples: { extraCharges: 'For example: each guest above the agreed number', duration: 'For example: 4 hours of service', turnaround: 'For example: final menu 2 weeks before the event', terms: TERMS },
  },
  venues: {
    description: 'A suitable event space with facilities and amenities for your celebration or gathering.',
    templates: [
      { label: 'Basic Venue Rental', name: 'Basic venue rental', description: 'Use of the venue for your event, with tables and chairs.', inclusions: ['Venue access', 'Tables and chairs', 'Basic facilities'], priceUnit: 'per_event' },
      { label: 'Full-Day Venue', name: 'Full-day venue rental', description: 'The venue for the whole day, with time to set up and clean up.', inclusions: ['Venue access for the day', 'Time for setup and cleanup', 'Tables and chairs', 'Basic facilities', 'Venue staff'], priceUnit: 'per_day' },
      { label: 'Venue with Amenities', name: 'Venue with amenities', description: 'The venue with the extras that make your event easier.', inclusions: ['Venue access', 'Tables and chairs', 'Air conditioning', 'Basic sound system', 'Preparation room', 'Parking', 'Venue staff', 'Cleanup'], priceUnit: 'per_event' },
    ],
    inclusions: ['Generator', 'Stage', 'Rooms for guests'],
    exclusions: ['Catering', 'Decorations', 'Corkage', 'Extra hours'],
    examples: { extraCharges: 'For example: each extra hour, or electricity for a band', duration: 'For example: 5 hours, plus 2 hours for setup', turnaround: 'For example: open for setup from 8 in the morning', terms: 'For example: music ends at 10 in the evening. No nails or tape on the walls.' },
  },
  'event-styling-florists': {
    description: 'Customized event styling and decoration to create a memorable atmosphere for your celebration.',
    templates: [
      { label: 'Basic Styling', name: 'Basic event styling', description: 'A simple, neat setup for small celebrations.', inclusions: ['Backdrop', 'Table decorations', 'Setup and dismantling'], priceUnit: 'per_event' },
      { label: 'Standard Styling', name: 'Standard event styling', description: 'Styling for the main areas of your event, in your theme and colors.', inclusions: ['Backdrop', 'Table decorations', 'Floral arrangements', 'Entrance decoration', 'Cake table styling', 'Setup and dismantling'], priceUnit: 'per_event' },
      { label: 'Premium Styling', name: 'Premium event styling', description: 'Complete styling of your venue, planned with you from the first idea.', inclusions: ['Design meeting', 'Stage and backdrop', 'Table decorations', 'Fresh flower arrangements', 'Entrance decoration', 'Ceiling and draping', 'Cake table styling', 'Setup and dismantling'], priceUnit: 'per_event' },
    ],
    inclusions: ['Bridal bouquet', 'Entourage flowers', 'Balloon decorations', 'Welcome sign'],
    exclusions: ['Travel outside the city', 'Bridal bouquet', 'Lights', 'Tables and chairs'],
    examples: { extraCharges: 'For example: fresh flowers instead of artificial', duration: 'For example: setup takes 5 hours', turnaround: 'For example: ready 2 hours before the event', terms: 'For example: rented decorations stay our property after the event.' },
  },
  'event-coordinators': {
    description: 'Planning and coordination that keeps your event organized, so you can enjoy it with your guests.',
    templates: [
      { label: 'Day-of Coordination', name: 'On-the-day coordination', description: 'We run your event on the day, so you can enjoy it with your guests.', inclusions: ['Planning meeting', 'Event timeline', 'Supplier coordination', 'Coordinators on the day'], priceUnit: 'per_event' },
      { label: 'Partial Planning', name: 'Partial planning', description: 'You started already. We help you finish the plan and run the day.', inclusions: ['Planning meetings', 'Review of your plan', 'Help choosing suppliers', 'Event timeline', 'Supplier coordination', 'Coordinators on the day'], priceUnit: 'per_event' },
      { label: 'Full Planning', name: 'Full planning and coordination', description: 'Help from the first idea until the end of your event.', inclusions: ['Planning meetings', 'Budget planning', 'Help choosing suppliers', 'Theme and design ideas', 'Guest list and invitations', 'Event timeline', 'Supplier coordination', 'Coordinators on the day'], priceUnit: 'per_event' },
    ],
    inclusions: ['Guest registration', 'Rehearsal'],
    exclusions: ['Payment of other suppliers', 'Travel outside the city', 'Overtime'],
    examples: { extraCharges: 'For example: each extra coordinator', duration: 'For example: 12 hours on the day', turnaround: 'For example: final timeline 1 week before the event', terms: TERMS },
  },
  'hair-makeup': {
    description: 'Hair and makeup that suits you and lasts through your event.',
    templates: [
      { label: 'Bridal Makeup', name: 'Bridal hair and makeup', description: 'Hair and makeup for the bride on the wedding day.', inclusions: ['Bridal makeup', 'Hairstyling', 'Makeup retouching'], priceUnit: 'per_event' },
      { label: 'Bridal Party', name: 'Bridal party hair and makeup', description: 'Hair and makeup for the bride and the people beside her.', inclusions: ['Bridal makeup', 'Hairstyling', 'Makeup for the entourage', 'Makeup for the mothers', 'Makeup retouching'], priceUnit: 'per_event' },
      { label: 'Full Glam Package', name: 'Full glam package', description: 'A complete look for a debut, pageant, photo session or party.', inclusions: ['Full glam makeup', 'Hairstyling', 'False lashes', 'Makeup retouching'], priceUnit: 'per_head' },
    ],
    inclusions: ['Trial makeup', 'Airbrush makeup', 'Groom grooming', 'Travel to your venue'],
    exclusions: ['Trial makeup', 'Travel outside the city', 'Hair extensions', 'Additional entourage services'],
    examples: { extraCharges: 'For example: each extra person', duration: 'For example: 2 hours for each person', turnaround: 'For example: we start 4 hours before the ceremony', terms: TERMS },
  },
  'sounds-lights': {
    description: 'Sound and lighting for your event, set up and operated by our team.',
    templates: [
      { label: 'Basic Setup', name: 'Basic sound setup', description: 'Clear sound for speeches and music at small events.', inclusions: ['Sound system', 'Microphones', 'Sound operator', 'Delivery and setup'], priceUnit: 'per_event' },
      { label: 'Standard Setup', name: 'Standard sounds and lights', description: 'Sound and party lights for celebrations and programs.', inclusions: ['Sound system', 'Wireless microphones', 'Party lights', 'Sound operator', 'Delivery and setup'], priceUnit: 'per_event' },
      { label: 'Complete Production', name: 'Complete sounds and lights production', description: 'Stage, sound, lighting and screen for bigger events.', inclusions: ['Sound system', 'Wireless microphones', 'Stage lighting', 'LED wall', 'Stage and truss', 'Technical crew', 'Delivery and setup'], priceUnit: 'per_event' },
    ],
    inclusions: ['DJ', 'Smoke machine', 'Generator', 'Projector and screen'],
    exclusions: ['Generator', 'Travel outside the city', 'Electricity fees of the venue', 'Overtime'],
    examples: { extraCharges: 'For example: each hour after midnight', duration: 'For example: 6 hours', turnaround: 'For example: ready 2 hours before the program', terms: 'For example: the venue provides enough electricity.' },
  },
  'hosts-entertainment': {
    description: 'Live entertainment that keeps your guests involved and your program moving.',
    templates: [
      { label: 'Solo Performer', name: 'Solo performer', description: 'One host, singer or performer for your event.', inclusions: ['Performance', 'Planning call', 'Own costume or outfit'], priceUnit: 'per_event' },
      { label: 'Acoustic Band', name: 'Acoustic band', description: 'Live acoustic music for your ceremony, dinner or party.', inclusions: ['Live band', 'Song requests', 'Own instruments', 'Sound check before the event'], priceUnit: 'per_event' },
      { label: 'Full Entertainment', name: 'Full entertainment package', description: 'Host, music and games for the whole program.', inclusions: ['Host or emcee', 'Live band or DJ', 'Games for guests', 'Program planning', 'Coordination with your suppliers'], priceUnit: 'per_event' },
    ],
    inclusions: ['Dancers', 'Magician', 'Mascot', 'Game prizes'],
    exclusions: ['Sound system', 'Travel outside the city', 'Game prizes', 'Meals of the performers'],
    examples: { extraCharges: 'For example: each extra set', duration: 'For example: 3 sets of 45 minutes', turnaround: 'For example: song list 1 week before the event', terms: 'For example: performers need a changing room and a meal.' },
  },
  'cakes-desserts': {
    description: 'Cakes and desserts made for your event and its theme.',
    templates: [
      { label: 'Celebration Cake', name: 'Celebration cake', description: 'A cake made for the theme of your event.', inclusions: ['Customized cake', 'Choice of flavor', 'Cake topper'], priceUnit: 'per_item' },
      { label: 'Cake and Cupcakes', name: 'Cake and cupcakes', description: 'A main cake with matching cupcakes for your guests.', inclusions: ['Customized cake', 'Matching cupcakes', 'Choice of flavor', 'Cake topper', 'Boxes'], priceUnit: 'per_set' },
      { label: 'Dessert Table', name: 'Dessert table', description: 'A styled table of desserts for your guests.', inclusions: ['Customized cake', 'Assorted desserts', 'Cupcakes', 'Table styling', 'Serving trays', 'Setup'], priceUnit: 'per_event' },
    ],
    inclusions: ['Delivery', 'Cake stand', 'Cake tasting'],
    exclusions: ['Delivery outside the city', 'Cake stand', 'Fresh flowers'],
    examples: { extraCharges: 'For example: each extra layer', duration: 'For example: setup takes 1 hour', turnaround: 'For example: order 2 weeks before the event', terms: 'For example: the design is final 1 week before the event.' },
  },
  rentals: {
    description: 'Equipment and furniture for your event, clean and ready to use.',
    templates: [
      { label: 'Basic Rental Set', name: 'Basic rental set', description: 'Tables and chairs for small gatherings.', inclusions: ['Tables', 'Chairs'], priceUnit: 'per_set' },
      { label: 'Standard Set', name: 'Standard rental set', description: 'Tables, chairs and covers, brought to your event.', inclusions: ['Tables', 'Chairs', 'Table covers', 'Chair covers', 'Delivery and pickup'], priceUnit: 'per_set' },
      { label: 'Complete Event Setup', name: 'Complete event setup', description: 'All the basics for an outdoor or home event, set up for you.', inclusions: ['Tent', 'Tables', 'Chairs', 'Table covers', 'Chair covers', 'Plates and utensils', 'Delivery and pickup', 'Setup'], priceUnit: 'per_event' },
    ],
    inclusions: ['Photo booth', 'Fans or air coolers', 'Lights', 'Generator'],
    exclusions: ['Delivery outside the city', 'Setup', 'Damaged or lost items'],
    examples: { extraCharges: 'For example: delivery outside the city', duration: 'For example: rental for 1 day', turnaround: 'For example: delivered the day before the event', terms: 'For example: a deposit is returned when all items are complete.' },
  },
  souvenirs: {
    description: 'Souvenirs and printed items with your names, date or theme.',
    templates: [
      { label: 'Basic Giveaways', name: 'Basic giveaways', description: 'Simple keepsakes for your guests.', inclusions: ['Giveaway item', 'Thank-you tag'], priceUnit: 'per_item' },
      { label: 'Personalized Set', name: 'Personalized souvenirs', description: 'Giveaways with your names, date or event theme.', inclusions: ['Personalized item', 'Layout design', 'Thank-you tag', 'Individual packaging'], priceUnit: 'per_item' },
      { label: 'Invitations and Souvenirs', name: 'Invitations and souvenirs', description: 'Matching invitations and giveaways for your event.', inclusions: ['Invitation design', 'Printed invitations', 'Envelopes', 'Personalized item', 'Thank-you tag'], priceUnit: 'per_set' },
    ],
    inclusions: ['Loot bags', 'Digital invitation', 'Delivery'],
    exclusions: ['Delivery', 'Rush orders', 'Changes after you approve the layout'],
    examples: { extraCharges: 'For example: rush orders', duration: 'For example: minimum order of 50 pieces', turnaround: 'For example: ready 2 weeks after you approve the layout', terms: 'For example: check the spelling before you approve the layout.' },
  },
  transportation: {
    description: 'Comfortable transport for your event, with a driver who knows the way.',
    templates: [
      { label: 'Basic Rental', name: 'Basic vehicle rental', description: 'A vehicle with a driver for your event.', inclusions: ['Vehicle', 'Driver', 'Pickup and drop-off'], priceUnit: 'per_trip' },
      { label: 'Wedding Transport', name: 'Wedding transport', description: 'A clean, decorated car for the wedding day.', inclusions: ['Bridal car', 'Driver', 'Ribbon or flower decoration', 'Pickup and drop-off'], priceUnit: 'per_event' },
      { label: 'Premium Transport', name: 'Premium transport', description: 'Transport for the couple or hosts and their guests for the whole event.', inclusions: ['Bridal car', 'Van for the family', 'Drivers', 'Fuel', 'Waiting time at the venue', 'Pickup and drop-off'], priceUnit: 'per_event' },
    ],
    inclusions: ['Bus or coaster for guests', 'Bottled water'],
    exclusions: ['Fuel', 'Parking and toll fees', 'Trips outside the city', 'Overtime'],
    examples: { extraCharges: 'For example: each extra hour of waiting', duration: 'For example: 8 hours', turnaround: 'For example: at your door 30 minutes early', terms: TERMS },
  },
}

/** Every category has suggestions; an unknown or new one gets the general ones. */
export const suggestionsFor = (category: string): PackageSuggestions => SUGGESTIONS[category] ?? GENERIC

/** A package for a whole event is an organizer's, whatever the category. */
export function wholeEventSuggestions(eventName: string | undefined): PackageSuggestions {
  const event = !eventName || eventName === 'Other' ? 'event' : eventName.toLowerCase()
  const { exclusions, examples } = SUGGESTIONS['event-coordinators']
  return {
    description: 'We organize the whole event and bring the suppliers, for one price.',
    templates: [
      { label: 'Essentials', name: `Essential ${event} package`, description: 'The main services for your event, organized by one team for one price.', inclusions: ['Planning and coordination', 'Venue', 'Catering', 'Styling and decorations'], priceUnit: 'per_event' },
      { label: 'Complete event', name: `Complete ${event} package`, description: 'We organize the whole event and bring the suppliers, for one price.', inclusions: ['Planning and coordination', 'Venue', 'Catering', 'Styling and decorations', 'Photo coverage', 'Video coverage', 'Sounds and lights', 'Host or emcee', 'Cake'], priceUnit: 'per_event' },
    ],
    inclusions: ['Hair and makeup', 'Souvenirs', 'Invitations', 'Transport'],
    exclusions: [...exclusions.slice(1), 'Extra guests'],
    examples: { ...examples, extraCharges: 'For example: each guest above the agreed number' },
  }
}
