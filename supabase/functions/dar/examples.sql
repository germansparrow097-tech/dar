create table public.demo_homes(
 id integer primary key check(id between 10 and 99),
 city text not null,area text not null,title text not null,price integer not null,rooms integer not null,
 owner text not null, latitude float8 not null, longitude float8 not null, photo integer not null,
 description text not null);
alter table public.demo_homes enable row level security;
revoke all on public.demo_homes from anon, authenticated;
grant select on public.demo_homes to anon,authenticated;
create policy browse_examples on public.demo_homes for select to anon,authenticated using(true);
insert into public.demo_homes values
(10,'Casablanca','Gauthier','Appartement lumineux',4500,2,'Yasmine',33.589,-7.632,0,'Salon ensoleillé et balcon au cœur de Gauthier.'),
(11,'Rabat','Agdal','Studio avec terrasse',3200,1,'Mehdi',33.995,-6.851,1,'Studio meublé au calme avec terrasse.'),
(12,'Kénitra','Maâmora','Appartement avec balcon',3400,2,'Imane',34.255,-6.581,4,'Deux chambres et un grand séjour près des commerces.'),
(13,'Salé','Tabriquet','Studio meublé',2300,1,'Amine',34.047,-6.811,3,'Studio fonctionnel à proximité du tramway.'),
(14,'Marrakech','Guéliz','Maison avec patio',6400,3,'Salma',31.634,-8.011,2,'Trois chambres autour d’un patio ombragé.'),
(15,'Rabat','Hay Riad','Villa avec piscine',18500,4,'Omar',33.96,-6.866,5,'Villa familiale avec piscine et jardin privé.'),
(16,'Kénitra','Centre-ville','Studio proche de la gare',2400,1,'Sara',34.258,-6.59,1,'Studio avec cuisine équipée et coin bureau.'),
(17,'Salé','Bettana','Maison familiale',4200,3,'Rania',34.035,-6.807,2,'Maison de trois chambres avec cour intérieure.'),
(18,'Casablanca','Maârif','Studio moderne',3800,1,'Adam',33.582,-7.641,3,'Studio lumineux avec cuisine ouverte.'),
(19,'Marrakech','Hivernage','Appartement avec terrasse',5600,2,'Nora',31.622,-8.009,4,'Deux chambres avec terrasse et séjour spacieux.');
