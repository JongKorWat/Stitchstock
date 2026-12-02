/**
 * Synthetic demo data. No real company, customer, or supplier data.
 *
 * Deliberately includes: A17 (the judge case), a quoted comma in a name,
 * a new SKU, a missing SKU, a zero-sold SKU, a 0 -> 2 SKU (percentage N/A),
 * and a slow mover with high coverage.
 */
export const DEMO_LAST_WEEK_FILE = "last-week.csv";

export const DEMO_THIS_WEEK_FILE = "this-week.csv";

export const DEMO_LAST_WEEK_CSV = `sku,name,units_sold,on_hand
A17,Bamboo Cutlery Set,14,40
B04,"Recycled Notebook, A5",120,300
C11,Beeswax Wrap Roll,9,12
D22,Glass Spray Bottle,0,50
E33,Cork Coaster Pack,60,90
F44,Solar Lantern,35,20
H66,Bulk Oat Milk Carton,80,400
M01,Discontinued Canvas Tote,12,3
Z90,Zero Seller Sample,0,4
`;

export const DEMO_THIS_WEEK_CSV = `sku,name,units_sold,on_hand
A17,Bamboo Cutlery Set,28,6
B04,"Recycled Notebook, A5",126,290
C11,Beeswax Wrap Roll,0,10
D22,Glass Spray Bottle,2,30
E33,Cork Coaster Pack,58,12
F44,Solar Lantern,61,4
H66,Bulk Oat Milk Carton,30,400
N77,New Linen Apron,5,2
Z90,Zero Seller Sample,0,4
`;
