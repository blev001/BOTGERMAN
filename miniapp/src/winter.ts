import catalog from "../../app/reward_catalog.json";

export const winter=catalog.winter;
export const winterEnd=Date.parse(winter.until);
export const winterLabel=`Новогодняя акция · ${winter.price} BC · до 10 января 2027 включительно (МСК)`;
