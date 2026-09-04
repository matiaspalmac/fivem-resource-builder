Config = {}

Config.ShopCoords = vector3(25.0, -1347.0, 29.5)
Config.MaxQty = 100
Config.MaxTransaction = 100000 -- ceiling on any single purchase total
Config.BuyCooldown = 2 -- seconds between purchases per player

Config.Items = {
    water = { label = 'Water', price = 5 },
    bread = { label = 'Bread', price = 8 },
    phone = { label = 'Phone', price = 250 },
}
