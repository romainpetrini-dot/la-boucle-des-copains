// Event facts and future integrations. Only populate URLs with verified official resources.
window.EVENT_CONFIG=Object.freeze({
 startAt:'2027-05-15T08:00:00+02:00',endAt:'2027-05-15T20:00:00+02:00',
 venue:{name:'Salle des Sociétés',latitude:45.5562,longitude:5.0794},
dateLabel:'15 MAI 2027',location:'Saint-Georges-d’Espéranche',hours:'8 H — 20 H',firstDeparture:8,lastDeparture:19,durationHours:12,distanceKm:6,elevationM:130,capacity:150,
 // Formulaire Google unique (toutes les demandes) : coller ici le lien du formulaire, et l'identifiant entry.XXXX de la question « Votre demande ».
 googleForm:{url:'https://docs.google.com/forms/d/e/1FAIpQLSeRXS1pP8LyUWNuBD26fwrVlPBIXTOsQoyLFkjIpuw8GMy90w/viewform',motifEntry:'entry.343458389'},
 // Adresse du site en ligne (image de partage, liens complets)
 siteUrl:'https://laboucledescopains.fr',
 // Rubriques masquées pour l'instant (retirer un nom pour la réafficher) : mur, binome, direct (Jour J, résultats, album)
 hide:['mur','binome','direct'],
 // Statistiques de visite Umami : coller ici le « Website ID » donné par umami.is
 umami:{websiteId:'73398d3b-1edb-4c25-8fa8-6991f55adc36',src:'https://cloud.umami.is/script.js'},
 email:'laboucledescopains@hotmail.com',registration:{open:false,url:null,openingAt:null},rulesUrl:null,partnershipDossierUrl:null,
 instagram:'https://www.instagram.com/laboucledescopains/',facebook:'https://www.facebook.com/share/19ZbFUZ5Uy/',facebookIsSearch:false,
 sponsorPacks:[
 {id:'coup-de-pouce',name:'Coup de Pouce',price:'En nature',tag:'Un soutien concret',benefits:['Produits, lots, matériel ou prestations utiles','Story Instagram collective','Nom sur le panneau partenaires','Mise en avant des produits utilisés ou remis']},
 {id:'bronze',name:'Bronze',price:'Montant sur demande',tag:'La visibilité locale',benefits:['Logo sur le panneau partenaires','Visuel et mention dans une publication Instagram collective','Diffusion possible d’une offre ou d’un bon de réduction','Remerciement collectif au micro']},
 {id:'argent',name:'Argent',price:'Montant sur demande',tag:'Votre activité en lumière',benefits:['Tous les avantages Bronze','2 dossards offerts sur demande','Story dédiée à votre activité','Flyers, cartes ou bons sur un présentoir partagé','Mention nominative au micro']},
 {id:'or',name:'Or',price:'Montant sur demande',tag:'Une présence renforcée',flexible:true,benefits:['Tous les avantages Argent','3 dossards au total offerts sur demande','Publication dédiée','Logo très visible sur les supports','Banderole possible et départ horaire associé']},
 {id:'majeur',name:'Partenaire Majeur',price:'1 000 € et +',tag:'Au cœur de l’aventure',flexible:true,benefits:['Tous les avantages Or','5 dossards au total offerts sur demande','Visibilité premium sur la communication','Zone de visibilité privilégiée','Remise d’un prix et espace entreprise possible']}
 ],partners:[],route:{geojsonUrl:null,gpxUrl:null,elevationUrl:null,validated:false},media:{introVideo:'house-landscape.mp4',introPoster:'impact-landscape.jpg',heroVideo:null,heroPoster:null},
 // Dominant solid colors sampled from the supplied raster logo; original gradients preserved in logo.png.
 colors:{green:'#01381e',orange:'#e7490e',white:'#ffffff'}
});

