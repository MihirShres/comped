// Real places near the pilot area, used only as TEST PINS on the Discover map for admins.
// They have NOT joined Shake On It and none of this is shown to creators or the public in the app.
// Names and positions are from OpenStreetMap (© OpenStreetMap contributors). The "example" line is made up.
// Delete this file, and the admin bits in OfferMap.tsx, once real restaurants are on the map.

export interface TestPlace { name: string; kind: string; street: string; area: string; lat: number; lng: number; example: string }

export const TEST_PLACES: TestPlace[] = [
  {"name": "Ethiopian Famous Restaurant", "kind": "Ethiopian", "street": "East 8th Street", "area": "Tempe", "lat": 33.42134, "lng": -111.92475, "example": "free a veggie combo plate for 1 TikTok"},
  {"name": "Kabuki Japanese Restaurant", "kind": "Japanese", "street": "East Tempe Marketplace Drive", "area": "Tempe", "lat": 33.43301, "lng": -111.90521, "example": "free a sushi roll for 1 TikTok"},
  {"name": "El Paisano Restaurant", "kind": "Mexican", "street": "1035 East Lemon Street", "area": "Tempe", "lat": 33.41649, "lng": -111.92256, "example": "free 2 tacos and a drink for 1 TikTok"},
  {"name": "The Way Station Restaurant and Bar", "kind": "Bar and grill", "street": "1929 East Rio Salado Parkway", "area": "Tempe", "lat": 33.42859, "lng": -111.90356, "example": "free a burger and fries for 1 TikTok"},
  {"name": "Phở Nhật Restaurant", "kind": "Vietnamese", "street": "East 8th Street", "area": "Tempe", "lat": 33.42115, "lng": -111.925, "example": "free a bowl of pho for 1 TikTok"},
  {"name": "Social Hall Restaurant", "kind": "Restaurant", "street": "715 South McClintock Drive", "area": "Tempe", "lat": 33.42279, "lng": -111.90865, "example": "free an entree for 1 TikTok"},
  {"name": "Tasty Thai Restaurant", "kind": "Thai", "street": "510 West Broadway Road", "area": "Tempe", "lat": 33.40757, "lng": -111.94669, "example": "free pad thai for 1 TikTok"},
  {"name": "Tang Restaurant", "kind": "Restaurant", "street": "1320 East Broadway Road", "area": "Tempe", "lat": 33.40826, "lng": -111.91684, "example": "free an entree for 1 TikTok"},
  {"name": "Osaka Grill Teriyaki & Roll", "kind": "Japanese", "street": "681 East Apache Boulevard", "area": "Tempe", "lat": 33.41407, "lng": -111.92902, "example": "free a teriyaki bowl for 1 TikTok"},
  {"name": "Vintage Bar & Grill", "kind": "Bar and grill", "street": "South Mill Avenue", "area": "Tempe", "lat": 33.42633, "lng": -111.94017, "example": "free a burger and fries for 1 TikTok"},
  {"name": "Zuma Grill", "kind": "Restaurant", "street": "South Mill Avenue", "area": "Tempe", "lat": 33.42461, "lng": -111.93982, "example": "free an entree for 1 TikTok"},
  {"name": "Hawaiian Bros Island Grill", "kind": "Restaurant", "street": "1346 S Rural Rd", "area": "Tempe", "lat": 33.4131, "lng": -111.92668, "example": "free an entree for 1 TikTok"},
  {"name": "Yogis Grill", "kind": "Restaurant", "street": "East Tempe Marketplace Drive", "area": "Tempe", "lat": 33.43438, "lng": -111.90203, "example": "free an entree for 1 TikTok"},
  {"name": "SakeBomber Sushi and Grill", "kind": "Japanese", "street": "1705 East Broadway Road", "area": "Tempe", "lat": 33.40711, "lng": -111.91148, "example": "free a sushi roll for 1 TikTok"},
  {"name": "Thirsty Lion Pub & Grill", "kind": "Bar and grill", "street": "2000 East Rio Salado Parkway", "area": "Tempe", "lat": 33.433, "lng": -111.90563, "example": "free a burger and fries for 1 TikTok"},
  {"name": "Med Fresh Grill", "kind": "Mediterranean", "street": "414 South Mill Avenue", "area": "Tempe", "lat": 33.42621, "lng": -111.94009, "example": "free a gyro plate for 1 TikTok"},
  {"name": "Native Grill & Wings", "kind": "American", "street": "1301 East Broadway Road", "area": "Tempe", "lat": 33.40714, "lng": -111.9173, "example": "free 10 wings for 1 TikTok"},
  {"name": "University Sports Grill", "kind": "Restaurant", "street": "740 South Mill Avenue", "area": "Tempe", "lat": 33.42233, "lng": -111.94041, "example": "free an entree for 1 TikTok"},
  {"name": "Slices Pizza", "kind": "Pizza", "street": "2000 East Rio Salado Parkway", "area": "Tempe", "lat": 33.43357, "lng": -111.90189, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "Gus's New York Pizza", "kind": "Pizza", "street": "829 South Rural Road", "area": "Tempe", "lat": 33.42119, "lng": -111.92588, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "Sauce Pizza & Wine", "kind": "Pizza", "street": "705 South Myrtle Avenue", "area": "Tempe", "lat": 33.42287, "lng": -111.938, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "414 Pub & Pizza", "kind": "Pizza", "street": "South Mill Avenue", "area": "Tempe", "lat": 33.42613, "lng": -111.9402, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "Slices pizza by the slice", "kind": "Pizza", "street": "East 6th Street", "area": "Tempe", "lat": 33.42421, "lng": -111.93954, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "Otto Pizza & Pastry", "kind": "Pizza", "street": "804 North Ash Avenue", "area": "Tempe", "lat": 33.42138, "lng": -111.94263, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "My Pie Pizza", "kind": "Pizza", "street": "777 South College Avenue", "area": "Tempe", "lat": 33.42292, "lng": -111.9348, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "Cafe Forté", "kind": "Café", "street": "East Main Street", "area": "Old Town Scottsdale", "lat": 33.49324, "lng": -111.92946, "example": "free a coffee and a pastry for 1 TikTok"},
  {"name": "Boss Pizza Kitchen", "kind": "Pizza", "street": "7125 East 2nd Street", "area": "Old Town Scottsdale", "lat": 33.49098, "lng": -111.92756, "example": "free a slice and a drink for 1 TikTok"},
  {"name": "Sauce Pizza & Wine", "kind": "Pizza", "street": "7135 East Camelback Road", "area": "Old Town Scottsdale", "lat": 33.50105, "lng": -111.92847, "example": "free a slice and a drink for 1 TikTok"},
];
