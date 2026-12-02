const locationGroups = {
  north: [
    'Hebbal', 'Hebbal Kempapura', 'Amruthahalli', 'Dasarahalli (Hebbal)', 'Byatarayanapura', 'Kodigehalli',
    'Sahakar Nagar', 'Judicial Layout', 'Jakkur', 'Yelahanka', 'Yelahanka New Town', 'Allalasandra', 'Kogilu',
    'Agrahara', 'Thanisandra', 'Nagawara', 'Hegde Nagar', 'GKVK', 'Vidyaranyapura', 'Jalahalli',
    'Doddabommasandra', 'BEL Circle', 'MS Palya', 'Attur Layout', 'Ramagondanahalli (Yelahanka)', 'Singanayakanahalli'
  ],
  airport: [
    'Bagalur', 'Bettahalasur', 'Chikkajala', 'Doddajala', 'Hunasamaranahalli', 'Sathanur', 'Razack Palya',
    'Shettigere', 'Sadahalli', 'Kempegowda International Airport', 'Airport Cargo Terminal', 'KIADB Aerospace Park',
    'Devanahalli', 'Vijayapura', 'Doddaballapura'
  ],
  immediateCorridor: [
    'Esteem Mall', 'Hebbal Junction', 'Hebbal Police Station', 'Anand Nagar', 'Ganganagar', 'RT Nagar', 'Sanjay Nagar',
    'KEB Layout', 'Geddalahalli (Sanjay Nagar)', 'RMV Extension', 'RMV 2nd Stage', 'Dollars Colony', 'Bhoopasandra',
    'Nagashettyhalli', 'Veterinary College', 'CBI Junction', 'Mekhri Circle', 'Sadashivanagar', 'Palace Grounds',
    'Cauvery Theatre', 'Palace Guttahalli', 'BDA Office', 'BDA Flyover', 'Lower Palace Orchards',
    'Upper Palace Orchards', 'Jayamahal', 'Vasanth Nagar', 'High Grounds', 'Windsor Square', 'Sophia Circle', 'Chalukya Circle'
  ],
  central: [
    'Cunningham Road', 'Millers Road', 'Shivajinagar', 'Cantonment', 'Benson Town', 'Richards Town', 'Frazer Town',
    'Cooke Town', 'Cox Town', 'Pulakeshinagar', 'Vidhana Soudha', 'Cubbon Park', 'Race Course Road',
    'Kumara Krupa Road', 'Seshadripuram', 'Gandhi Nagar', 'Majestic', 'KSR Railway Station', 'KR Circle',
    'Hudson Circle', 'MG Road', 'Brigade Road', 'Commercial Street', 'Richmond Town', 'Langford Town',
    'Shantinagar', 'Residency Road', 'Ashok Nagar', 'Wilson Garden', 'KR Market', 'Chamarajpet', 'UB City',
    'Museum Road', 'Richmond Circle', 'Corporation Circle', 'Town Hall', 'Lalbagh'
  ],
  east: [
    'HBR Layout', 'HRBR Layout', 'Kalyan Nagar', 'Kammanahalli', 'Banaswadi', 'Hennur', 'Horamavu', 'Babusapalya',
    'Kothanur', 'Hennur Gardens', 'Ramamurthy Nagar', 'TC Palya', 'Kasturi Nagar', 'Kaggadasapura', 'CV Raman Nagar',
    'Benniganahalli', 'KR Puram', 'Tin Factory', 'Old Madras Road', 'Dooravani Nagar', 'Ulsoor', 'Indiranagar',
    'Domlur', 'Jeevan Bima Nagar', 'HAL', 'New Thippasandra', 'Baiyappanahalli', 'Lingarajapuram'
  ],
  easternIt: [
    'Mahadevapura', 'Hoodi', 'Whitefield', 'ITPL', 'Kadugodi', 'Brookefield', 'AECS Layout', 'Kundalahalli',
    'Marathahalli', 'Doddanekundi', 'Varthur', 'Panathur', 'Bellandur', 'Devarabeesanahalli', 'Gunjur',
    'Sarjapur Road', 'Hoskote', 'Budigere Cross', 'Bagmane Tech Park', 'Manyata Tech Park', 'Embassy Tech Village',
    'RMZ Ecospace', 'RMZ Ecoworld'
  ],
  westNorthWest: [
    'Yeshwanthpur', 'Mathikere', 'IISc Campus', 'Gokula', 'Malleswaram', 'Rajajinagar', 'Mahalakshmi Layout',
    'Nandini Layout', 'Laggere', 'Peenya', 'Yeshwanthpur Industrial Area', 'Goraguntepalya', 'Jalahalli Cross',
    'T. Dasarahalli', 'Nagasandra', 'Bagalakunte', 'Chikkabanavara', 'Hesaraghatta', 'Madavara', 'Nelamangala',
    'Tumkur Road', 'Subramanyanagar', 'Srirampura', 'Okalipuram'
  ],
  southWest: [
    'Vijayanagar', 'Basaveshwaranagar', 'Kamakshipalya', 'Magadi Road', 'Nagarbhavi', 'Chandra Layout',
    'Deepanjali Nagar', 'Kengeri', 'RR Nagar', 'Kumbalgodu', 'Uttarahalli', 'Banashankari', 'Bidadi',
    'Ramanagara', 'Mysore Road', 'BSK 2nd Stage', 'BSK 3rd Stage', 'BSK 6th Stage', 'Padmanabhanagar'
  ],
  south: [
    'Basavanagudi', 'Hanumanthanagar', 'Jayanagar', 'JP Nagar', 'BTM Layout', 'Madiwala', 'Koramangala',
    'Adugodi', 'Dairy Circle', 'Silk Board', 'HSR Layout', 'Bommanahalli', 'Begur', 'Arekere', 'Hulimavu',
    'Bannerghatta Road', 'Gottigere', 'Konanakunte', 'Anjanapura', 'Kanakapura Road', 'Kumaraswamy Layout',
    'Tilak Nagar', 'Jayadeva Hospital'
  ],
  southernItIndustrial: [
    'Electronic City Phase 1', 'Electronic City Phase 2', 'Singasandra', 'Kudlu Gate', 'Hosa Road',
    'Beratena Agrahara', 'Bommasandra', 'Jigani', 'Chandapura', 'Attibele', 'Anekal', 'Sarjapur', 'Hosur Road'
  ],
  externalPeripheral: [
    'Chikkaballapura', 'Bagepalli', 'Gauribidanur', 'Tumakuru', 'Dabaspet', 'Kolar', 'Malur', 'Bangarapet',
    'Mysuru', 'Mandya', 'Hosur', 'Chintamani', 'Hindupur', 'Anantapur', 'Kanakapura', 'Magadi',
    'Other Karnataka', 'Other State'
  ]
};

const expandedLocalities = `
Sarakki
Konankunte Cross
Doddakallasandra
Gubbalala
Raghuvanahalli
Vajarahalli
Talaghattapura
Silk Institute
Mallasandra
Nagegowdanapalya
Adarsha Layout
Voderahalli
Thippasandra
Agara (Kanakapura Road)
Kaggalipura
Somanahalli
Udayapura
Saluhunase
Nettigere
Gulakamale
Bolare
Harohalli
Tataguni
JP Nagar 1st Phase
JP Nagar 2nd Phase
JP Nagar 3rd Phase
JP Nagar 4th Phase
JP Nagar 5th Phase
JP Nagar 6th Phase
JP Nagar 7th Phase
JP Nagar 8th Phase
JP Nagar 9th Phase
Puttenahalli
RBI Layout
Brigade Millennium
Chunchaghatta
Kothnur Dinne
Jaraganahalli
Elita Promenade
Panduranga Nagar
Jayanagar 1st Block
Jayanagar 2nd Block
Jayanagar 3rd Block
Jayanagar 4th Block
Jayanagar 5th Block
Jayanagar 6th Block
Jayanagar 7th Block
Jayanagar 8th Block
Jayanagar 9th Block
Ragigudda
Tilak Nagar
Byrasandra
South End Circle
RV Road
Rose Garden
Ashoka Pillar
Madhavan Park
Siddapura
Banashankari 1st Stage
Banashankari 2nd Stage
Banashankari 3rd Stage
Banashankari 5th Stage
Banashankari 6th Stage
Banashankari Temple
Banashankari TTMC
Kadirenahalli
Yarab Nagar
ISRO Layout
Vasanthapura
Chikkalasandra
Ittamadu
Kathriguppe
Hosakerehalli
Srinivasanagar
Girinagar
Avalahalli
Byatarayanapura (Mysore Road)
Uttarahalli Main Road
Subramanyapura
Turahalli
Happy Valley Layout
BEML Layout (Uttarahalli)
Poornaprajna Layout
Bharath Housing Society Layout
AGS Layout
Vishwa Bharathi Housing Society Layout
Channasandra (RR Nagar)
Kodipalya
Kengeri Satellite Town
Kommaghatta
Hemmigepura
Bheemanakuppe
Nadaprabhu Kempegowda Layout
Bilekahalli
Arekere
Kalena Agrahara
Kembathalli
Doddakammanahalli
Basavanapura
Tejaswini Nagar
Akshayanagar
Nyanappanahalli
Devarachikkanahalli
Vijaya Bank Layout
Ranka Colony
IIM Bangalore
Bannerghatta
Kalkere (Bannerghatta Road)
Sakalavara
BTM 1st Stage
BTM 2nd Stage
BTM 3rd Stage
BTM 4th Stage
Central Silk Board
Tavarekere (BTM)
Suddaguntepalya
Koramangala 1st Block
Koramangala 2nd Block
Koramangala 3rd Block
Koramangala 4th Block
Koramangala 5th Block
Koramangala 6th Block
Koramangala 7th Block
Koramangala 8th Block
Ejipura
Hongasandra
Garvebhavi Palya
Kudlu
HSR Layout Sector 1
HSR Layout Sector 2
HSR Layout Sector 3
HSR Layout Sector 4
HSR Layout Sector 5
HSR Layout Sector 6
HSR Layout Sector 7
Mangammanapalya
Somasundarapalya
Harlur
Electronic City
Konappana Agrahara
Doddathoguru
Neeladri Nagar
Bettadasanapura
Chikkathoguru
Rayasandra
Basapura
Hebbagodi
Huskur
Heelalige
Jigani Industrial Area
Sarjapura
Hosur
Basavanagudi
Gandhi Bazaar
NR Colony
Thyagarajanagar
Vishweshwarapura
Kalasipalya
Chamrajpet
Azad Nagar
Shankarapura
Mission Road
Richmond Circle
Shantinagar
Langford Road
Double Road
Residency Road
Vidhana Soudha
Chickpet
Seshadripuram
Vasanth Nagar
Mysore Road
Nayandahalli
Pantharapalya
Deepanjali Nagar
Bapujinagar
Chandra Layout
Attiguppe
RPC Layout
Hampi Nagar
Moodalapalya
Maruthi Nagar (Nagarbhavi)
Kottigepalya
Sunkadakatte
Herohalli
Ullal
Sir M Visvesvaraya Layout
Jnana Bharathi
Bangalore University
Kumbalgodu Industrial Area
Rajajinagar
Basaveshwaranagar
Mahalakshmi Layout
Mahalakshmipuram
Malleshwaram
Bagalagunte
Tumkur Road
Nelamangala
Domlur
Old Airport Road
Murugeshpalya
New Thippasandra
Mahadevapura
Marathahalli
Kadubeesanahalli
Bellandur
Devarabeesanahalli
Panathur
Munnekollal
Brookefield
Kundalahalli
Whitefield
EPIP Zone
Hoodi
Varthur
Gunjur
Balagere
Carmelaram
Doddakannelli
Kaikondrahalli
Kasavanahalli
Sarjapur Road
RT Nagar
Sanjaynagar
Ganganagar
Sadashivanagar
Palace Guttahalli
RMV Extension
Mathikere
New BEL Road
Sahakara Nagar
Jakkur
Thanisandra
Hennur
Kothanur (Hennur Road)
Banaswadi
Kalyan Nagar
Kammanahalli
Horamavu
Ramamurthy Nagar
HBR Layout
HRBR Layout
Frazer Town
Cox Town
Lingarajapuram
Kempegowda International Airport
Kalyani Magnum Tech Park
Brigade Software Park
Global Tech Park
IBC Knowledge Park
Bagmane Tech Park
Bagmane World Technology Center
Embassy TechVillage
Manyata Tech Park
International Tech Park Bangalore
Harohalli Industrial Area
Bidadi Industrial Area
Peenya Industrial Area
KSIT
KS School of Engineering
Dayananda Sagar Institutions
RV College of Engineering
BMS College of Engineering
PES University
Jain University (Kanakapura Road)
Christ University
National Law School of India University
Apollo Hospital (Bannerghatta Road)
Fortis Hospital (Bannerghatta Road)
Sagar Hospitals
Jayadeva Hospital
NIMHANS
Bangalore Hospital
BGS Gleneagles Global Hospital
Sri Sri Hospital
Victoria Hospital
St John's Hospital
Narayana Health City
Forum South Bengaluru
Vega City Mall
Royal Meenakshi Mall
Gopalan Arcade Mall
Jayanagar Shopping Complex
Mantri Square
Orion Mall
Majestic Bus Station
KSR Bengaluru Railway Station
SMVT Bengaluru Railway Station
Yeshwanthpur Railway Station
Banashankari Bus Station
Shantinagar Bus Station
Mysore Road Satellite Bus Station
Kanakapura
Harohalli
Ramanagara
Channapatna
Maddur
Srirangapatna
Malavalli
Kollegal
Chamarajanagar
T Narasipura
Sathanur
Tumakuru
Kunigal
Hassan
Doddaballapura
Chikkaballapura
Hoskote
Kolar
Malur
Bangarapet
Denkanikottai
Krishnagiri
`.split('\n').map((value) => value.trim()).filter(Boolean);

export const bengaluruLocations = [...new Set([...Object.values(locationGroups).flat(), ...expandedLocalities])];

export const bengaluruLocationAliases = {
  KIA: ['Kempegowda International Airport'],
  BIAL: ['Kempegowda International Airport'],
  Airport: ['Kempegowda International Airport'],
  Mekri: ['Mekhri Circle'],
  Mehkri: ['Mekhri Circle'],
  Mekhri: ['Mekhri Circle'],
  KRP: ['KR Puram'],
  'KR Puram': ['KR Puram'],
  Krishnarajapura: ['KR Puram'],
  Yeshwantpur: ['Yeshwanthpur'],
  Yesvantpur: ['Yeshwanthpur'],
  Malleshwaram: ['Malleswaram'],
  Malleswaram: ['Malleswaram'],
  'R T Nagar': ['RT Nagar'],
  'RT Nagar': ['RT Nagar'],
  'Rajarajeshwari Nagar': ['RR Nagar'],
  'R R Nagar': ['RR Nagar'],
  'E-City': ['Electronic City Phase 1', 'Electronic City Phase 2'],
  'Electronic City': ['Electronic City Phase 1', 'Electronic City Phase 2'],
  Manyata: ['Manyata Tech Park'],
  Manayata: ['Manyata Tech Park'],
  Guttahalli: ['Palace Guttahalli'],
  'Palace Guttahalli': ['Palace Guttahalli'],
  Chalukya: ['Chalukya Circle'],
  'Basaveshwara Circle': ['Chalukya Circle'],
  Cauvery: ['Cauvery Theatre'],
  'Kaveri Theatre': ['Cauvery Theatre'],
  Majestic: ['Majestic'],
  'Kempegowda Bus Station': ['Majestic'],
  KBS: ['Majestic'],
  'City Railway Station': ['KSR Railway Station'],
  SBC: ['KSR Railway Station'],
  Sophia: ['Sophia Circle'],
  'Sofia Circle': ['Sophia Circle'],
  Tumkur: ['Tumakuru'],
  Tumakuru: ['Tumakuru'],
  Mysore: ['Mysuru'],
  Mysuru: ['Mysuru']
  , 'Konankunte': ['Konanakunte']
  , 'Sarakkai': ['Sarakki']
  , 'JPN': ['JP Nagar']
  , 'J P Nagar': ['JP Nagar']
  , BSK: ['Banashankari']
  , 'RR Nagar': ['RR Nagar']
  , Vajrahalli: ['Vajarahalli']
  , Thalaghattapura: ['Talaghattapura']
  , Thurahalli: ['Turahalli']
  , Bangalore: ['Bengaluru']
  , 'E City': ['Electronic City']
};

export function normalizeLocationSearch(value = '') {
  return String(value)
    .toLocaleLowerCase('en-IN')
    .replace(/[.(),-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const aliasesByLocation = Object.entries(bengaluruLocationAliases).reduce((index, [alias, locations]) => {
  locations.forEach((location) => {
    if (!index[location]) index[location] = [];
    index[location].push(alias);
  });
  return index;
}, {});

export function findBengaluruLocations(query, limit = 12) {
  const normalizedQuery = normalizeLocationSearch(query);
  if (!normalizedQuery) return bengaluruLocations.slice(0, limit);

  return bengaluruLocations
    .map((location, originalIndex) => {
      const terms = [location, ...(aliasesByLocation[location] || [])].map(normalizeLocationSearch);
      const exact = terms.some((term) => term === normalizedQuery);
      const startsWith = terms.some((term) => term.startsWith(normalizedQuery));
      const partial = terms.some((term) => term.includes(normalizedQuery));
      return { location, originalIndex, rank: exact ? 0 : startsWith ? 1 : partial ? 2 : 3 };
    })
    .filter((entry) => entry.rank < 3)
    .sort((a, b) => a.rank - b.rank || a.location.localeCompare(b.location) || a.originalIndex - b.originalIndex)
    .slice(0, limit)
    .map((entry) => entry.location);
}
