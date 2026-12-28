/**
 * Promtale — Anonim & Lisanssız İçerik Kütüphanesi ve Dinamik Üreticisi
 * Tüm içerikler anonimdir veya kamu malı (lisanssız) geleneksel metinlerden oluşur.
 * Her metin Giriş – Gelişme – Sonuç duygusal akışına göre yapılandırılmıştır.
 * Tekrarsız hafıza + çok katmanlı cümle birleştirici ile her "Değiştir" tıkında
 * güncel ve özgün kombinasyonlar üretir.
 */

window.ContentLibrary = (() => {
  const SEEN_KEY = "promtale_seen_lessons_v1";

  const LIFE_LESSONS = [
    {
      id: "lesson-1",
      title: "Geç Kaldığını Sandığın An",
      theme: "Zaman",
      author: "Anonim",
      giris: {
        cue: "Sakin, göz teması kurarak başla...",
        text: "Bazen herkesin koştuğu bir yolda kendini geride kalmış hissedersin. Saatine bakarsın, başkalarının vardığı duraklara bakarsın ve kendi adımlarının yetmediğini düşünürsün."
      },
      gelisme: {
        cue: "Duyguyu derinleştir, ses tonunu biraz yumuşat...",
        text: "Oysa her ağacın çiçek açma mevsimi farklıdır. Toprağın altında kök salan bir tohum, dışarıdan bakıldığında hiçbir şey yapmıyor gibi görünür. Ama aslında fırtınalara dayanacak gücünü tam da o sessizlikte toplar. Kendi hızını başkalarının takvimiyle ölçtüğünde, kendi emeğine haksızlık edersin."
      },
      siir: {
        intro: "Şairin de dediği gibi;",
        text: "Her mevsimin bir vakti var, acele etme boşuna,\nSabırla bekleyen gonca açar kendi coşkusuna.\nBaşkasının saatine bakıp üzme güzel gönlünü,\nSenin yolun senin için, yürürsün kendi doğrusuna."
      },
      sonuc: {
        cue: "Kararlı ve umut veren bir kapanış yap...",
        text: "İşte bu dizelerin de hatırlattığı gibi; geç kalmadın. Senin hikayen başkasının sayfasından okunamaz. Bugün attığın küçük ama samimi adım, yarının en sağlam temeli olacak."
      }
    },
    {
      id: "lesson-2",
      title: "Kırıldığı Yerden Güçlenmek",
      theme: "Cesaret",
      author: "Anonim",
      giris: {
        cue: "İçten bir nefes al, samimi bir başlangıç yap...",
        text: "Hayatta en çok korktuğumuz şeylerden biri, emek verdiğimiz bir şeyin dağılmasıdır. Planlar bozulur, kapılar kapanır ve bir an için elinde sadece sessizlik kalır."
      },
      gelisme: {
        cue: "Vurguyu artır, kendi deneyiminden izler hissettir...",
        text: "Ama geriye dönüp baktığında şunu fark edersin: Seni büyüten günler, her şeyin yolunda gittiği günler değildi. Tam olarak 'buradan nasıl çıkacağım' dediğin o akşamlar, içinde hiç bilmediğin bir direnci uyandırdı. Düşmek bir son değil, yere ne kadar sağlam basabileceğini öğrendiğin andır."
      },
      siir: {
        intro: "Şairin de dediği gibi;",
        text: "Düşmekten korkma sakın, toprak seni tanır,\nHer fırtınadan sonra dallar yeniden uyanır.\nKırıldığı yerden sızar insanın asıl ışığı,\nEn zorlu gecelerde kalp kendi gücünü sınar."
      },
      sonuc: {
        cue: "Duraksayarak ve güvenle bitir...",
        text: "Bu sözün de söylediği gibi, kırıldığın yerden utanma. Çünkü insan en çok, kendini yeniden inşa ettiği yerden ışık saçar."
      }
    },
    {
      id: "lesson-3",
      title: "Sessizliğin Öğrettiği",
      theme: "İç Huzur",
      author: "Anonim",
      giris: {
        cue: "Yavaş ve dingin bir tonda başla...",
        text: "Gürültünün içinde yaşarken en kolay unuttuğumuz şey, kendi iç sesimizdir. Sürekli birilerine yetişmeye, bir şeyleri açıklamaya ve her anı doldurmaya çalışırız."
      },
      gelisme: {
        cue: "Nefes payı bırak, dinleyiciyi düşündür...",
        text: "Bir gün her şeyi durdurup sadece oturduğunda, önce o sessizlikten ürkersin. Çünkü kaçtığın tüm sorular oradadır. Ama sabredip dinlediğinde, gürültünün sakladığı gerçekler tek tek yüzeye çıkar. Neyi gerçekten istediğini, kiminle yürümek istediğini ve neyin artık yük olduğunu sadece sessizlikte duyarsın."
      },
      siir: {
        intro: "Şairin de dediği gibi;",
        text: "Sözün tükendiği yerde başlar asıl cümle,\nKalabalık yorar da, sükut iyi gelir gönüle.\nDışarıdaki fırtınayı susturmasan da olur,\nİçindeki odaya dön, huzur orada bürünür güle."
      },
      sonuc: {
        cue: "Sıcak bir gülümsemeyle sonlandır...",
        text: "Dizelerin de fısıldadığı gibi, her şeye cevap vermek zorunda değilsin. Bazen en güçlü cümle, kendine ayırdığın o sakin beş dakikadır."
      }
    },
    {
      id: "lesson-4",
      title: "Yarım Kalanların Değeri",
      theme: "Emek",
      author: "Anonim",
      giris: {
        cue: "Merak uyandıran, net bir tonla başla...",
        text: "İnsanlar sadece bitmiş eserleri alkışlar. Kimse masanın üzerinde biriken karalamaları, silinen satırları ya da uykusuz kalınan geceleri görmez."
      },
      gelisme: {
        cue: "Kararlılık ve emek duygusunu öne çıkar...",
        text: "Sen de bazen 'henüz olmadı' diye vazgeçmenin eşiğine geliyorsun. Oysa bugün yarım görünen her çaba, yarın ustalaşacağın işin provasıdır. Hiçbir samimi emek boşa gitmez; sadece şekil değiştirir ve seni bir sonraki adıma hazırlar."
      },
      siir: {
        intro: "Şairin de dediği gibi;",
        text: "Taşı delen suyun gücü değil, damlanın sebatıdır,\nYarım kalan her satır, yarının en güzel sanatıdır.\nBugün kimse görmese de attığın her dürüst adım,\nZamanı geldiğinde emeğinin en berrak kanıtıdır."
      },
      sonuc: {
        cue: "Güçlü ve motive edici bir kapanış...",
        text: "Bu dörtlükten çıkaracağımız ders çok net: sonucu hemen görmesen de devam et. Çünkü büyük değişimler, kimsenin bakmadığı o sıradan günlerde başlar."
      }
    }
  ];

  const POEM_INTROS = [
    "Şairin de dediği gibi;",
    "Bir dörtlükte şöyle anlatılır;",
    "Eski bir dizede de dendiği gibi;",
    "Dizelerin de hatırlattığı üzere;"
  ];

  const THEME_QUATRAINS = {
    Zaman: [
      {
        poem: "Vakit akar su gibi, tutulmaz avuçlarda,\nÖmür denen yolculuk saklıdır şu anlarda.\nBaşkasının hızına bakıp yorma kendini,\nHer çiçek kendi gününde açar baharlarda.",
        takeaway: "İşte bu dörtlüğün de söylediği gibi; saatlere değil, yönüne güven. Doğru yoldaki sakin bir adım, yanlış yoldaki koşudan her zaman daha kıymetlidir."
      },
      {
        poem: "Geçti sanma günlerin, her an bir iz bırakır,\nKaranlıkta bekleyen tohum güneşe çıkar.\nAcele eden yolcu menzili şaşırır da,\nKendi vaktini bilen hedefine sağlam varır.",
        takeaway: "Kısacası, acele etme; senin için yazılmış olan hiçbir ders, sen hazır olmadan kapını çalmaz."
      }
    ],
    Cesaret: [
      {
        poem: "Korkuyu yanına al, yine de at adımı,\nYürümeden bilemezsin rüzgarın tadını.\nFener sadece önünü aydınlatsa da yeter,\nİlk adımı atan yazar kendi adını.",
        takeaway: "Bu dizelerden çıkaracağımız sonuç şu: mükemmel anı bekleme. Bugün olduğun halinle başla, gerisi yolda şekillenir."
      },
      {
        poem: "Kafes güvenli görünür, gökyüzü biraz uzak,\nKanatların var iken yerde kalmak mı tuzak?\nTitrese de ellerin, kur o ilk cümleni,\nCesaret bulaşıcıdır, karanlığı böler bıçak.",
        takeaway: "O halde korkunu yanına al ve yine de konuş; çünkü dünya senin gerçek sesini duymayı bekliyor."
      }
    ],
    "İç Huzur": [
      {
        poem: "Dışarıda fırtına, içeride sakin bir oda,\nGereksiz yükleri bırak, çıkma hiç yolda.\nHuzur aranan değil, izin verilen bir haldir,\nBir derin nefesle başlar her şey şu anda.",
        takeaway: "Şairin de işaret ettiği gibi; kalbindeki ağırlığı bugün bırak. Şu an, tam burada yeniden başlamak için her şeye sahipsin."
      },
      {
        poem: "Ne geçmişin keşkesi, ne yarının telaşı,\nSakin tutabilen kazanır içindeki savaşı.\nKendine şefkat göster, omuzlarını biraz sal,\nDingin bir gönüldür hayatın en güzel taşı.",
        takeaway: "Bu yüzden kendine iyi davran; çünkü en uzun yolculuğu kendinle yapacaksın."
      }
    ],
    Emek: [
      {
        poem: "Kimse görmez masadaki silinen satırları,\nHerkes alkışlar sadece bitmiş anıları.\nOysa taşı delen şey damlanın sabrıdır,\nEmekle örülen duvar tutar yarınları.",
        takeaway: "Buradan çıkaracağımız ders çok açık: yaptığın işe kalbini koymaya devam et. Gerçek emek hiçbir zaman karşılıksız kalmaz."
      },
      {
        poem: "Bugün attığın tuğla yarın sığınağın olur,\nDürüstçe çalışan el elbet yolunu bulur.\nZahmetsiz gelen rüzgar geldiği gibi geçer,\nAlın teriyle kurulan her eser kalıcı olur.",
        takeaway: "Sen de vazgeçmeden devam et; çünkü ustalık, herkesin bıraktığı yerde kalabilenlerin ödülüdür."
      }
    ],
    Sabır: [
      {
        poem: "Sabır beklemek değil, fırtınada durmaktır,\nDalgalar yükselirken yelkenini kurmaktır.\nOlgunlaşan her meyve tam vaktinde düşer,\nZamanla kavga değil, dostça yol almaktır.",
        takeaway: "İşte bu dizelerin de öğrettiği gibi; zamanı zorlama, sadece doğru yönde kalmaya devam et."
      }
    ],
    Değişim: [
      {
        poem: "Ellerin geçmişle doluyken tutamazsın yeniyi,\nBazen bırakmak gerekir yoran eski gemiyi.\nBir sayfayı çevirmek inkar değildir dünü,\nKaranlıktan geçmeden açmaz tırtıl kanadını.",
        takeaway: "Sonuç olarak; bırakman gerekeni bugün bırak. Çünkü hafifleyen sadece sırtın değil, yarınların da olacak."
      }
    ],
    İnsanlık: [
      {
        poem: "Büyük sahne gerekmez bir kalbe dokunmaya,\nBeş saniyelik tebessüm yeter yükü almaya.\nSözünle iyileştir, bakışınla güven ver,\nDünya güzeldir ancak iyilikle kalmaya.",
        takeaway: "Bu dörtlükten çıkaracağımız en sade gerçek şu: bugün birinin hayatına küçük bir ışık olman bile yaşamaya değer bir anlamdır."
      }
    ],
    "Kendini Tanımak": [
      {
        poem: "Dışarıda ararsın, oysa pusula içindedir,\nBaşkasının gölgesi kendi ışığını gizler.\nKendi sesini duyduğunda dağılır tüm sis,\nÖzüne dönen insan en doğru yolu izler.",
        takeaway: "Özetle; kendinden kaçma, kendine yaklaş. Aradığın cevapların çoğu zaten senin içinde bekliyor."
      }
    ]
  };

  // Çok katmanlı dinamik üretici havuzu (8 tema x [giriş açılışı + giriş bağlamı] x [gelişme çekirdeği + gelişme derinliği] x [şiir dörtlüğü + çıkarım])
  const DYNAMIC_POOLS = {
    Zaman: {
      titles: ["Vaktin Bilgeliği", "Kendi Takvimin", "Doğru Anın Sırrı", "Akıp Gidenin Ardındaki"],
      girisOpen: [
        "Herkesin hızla bir yerlere yetişmeye çalıştığı bu çağda, insan bazen kendi zamanını kaçırıyor.",
        "Ekranlarda başkalarının en parlak anlarını izlerken, kendi yolumuzun yavaş olduğunu sanabiliyoruz.",
        "Bir şeyin hemen olmasını isterken, aslında onun olgunlaşma hakkını elinden alıyoruz.",
        "Takvim yaprakları hızla düşerken, insan bazen kendi hayatının seyircisi gibi hisseder."
      ],
      girisBridge: [
        "Oysa zaman, yarışılacak bir rakip değil; içine anlam koyacağın bir alandır.",
        "Ve tam bu noktada kendine sorman gereken tek bir soru vardır: Nereye koşuyorum?"
      ],
      gelismeCore: [
        "Gerçek değişimler bir gecede görünmez. Her gün attığın görünmez adımlar birikir ve bir sabah herkesin 'şans' dediği o noktaya ulaşırsın.",
        "Bugün boşa geçtiğini sandığın saatler bile sana bir şey öğretiyor. Hangi yolun sana ait olmadığını görmek de yolun yarısıdır.",
        "Toprağa atılan tohum bile ilk gün filiz vermez; önce karanlıkta kök salar, sonra güneşe uzanır."
      ],
      gelismeDepth: [
        "Yavaş ilerlemek, durmak değildir; aksine fırtınada devrilmeyecek kadar sağlam kök salmaktır.",
        "Kendi hızına saygı duyduğunda, karmaşanın içindeki sessiz düzeni fark etmeye başlarsın.",
        "Kendine tanıdığın her gün, yarın kuracağın cümlelerin ağırlığını ve samimiyetini artırır."
      ],
      sonuc: [
        "Saatlere değil, yönüne güven. Doğru yoldaki sakin bir adım, yanlış yoldaki koşudan her zaman daha kıymetlidir.",
        "Acele etme; senin için yazılmış olan hiçbir ders, sen hazır olmadan kapını çalmaz.",
        "Bugünü tüketmek için değil, bugünde bir iz bırakmak için yaşa."
      ]
    },
    Cesaret: {
      titles: ["İlk Adımın Hafifliği", "Korkuya Rağmen", "Kendi Sesini Bulmak", "Sınırın Ötesi"],
      girisOpen: [
        "İnsanı en çok yoran şey yaptığı hatalar değil, denemeye cesaret edemediği ihtimallerdir.",
        "Konforlu bir sessizlik, dışarıdaki hayattan daha güvenli görünebilir; ta ki içindeki sesi duyana kadar.",
        "Başkalarının onayını beklediğin sürece, kendi hayatının direksiyonunu başkalarına bırakmış olursun.",
        "Bazen bir cümleyi kurmaktan, bir kamerayı açmaktan ya da yeni bir yola çıkmaktan çekiniriz."
      ],
      girisBridge: [
        "Çünkü kaybetmekten değil, yargılanmaktan korkarız.",
        "Oysa en büyük özgürlük, o ilk tereddütü aştığın saniyede başlar."
      ],
      gelismeCore: [
        "İlk adımı attığında yolun tamamını görmek zorunda değilsin. Fener sadece önündeki iki metreyi aydınlatır; sen yürüdükçe karanlık açılır.",
        "Korkusu olmayan insan cesur değildir; sadece henüz sınırına yaklaşmamıştır. Asıl cesaret, kalbin hızlanırken bile devam etmektir.",
        "İçindeki tereddüt sesi ne kadar yüksekse, yapacağın şey aslında senin için o kadar değerlidir."
      ],
      gelismeDepth: [
        "Hata yapmaktan korkma; çünkü hiç tökezlemeyenler, hiçbir yeni kapı çalmamış olanlardır.",
        "Kendine inandığın o tek bir an, dışarıdan gelen yüzlerce şüpheyi susturmaya yeter.",
        "İlk cümleyi söyledikten sonra omuzlarındaki yükün nasıl hafiflediğini ancak başlayınca görürsün."
      ],
      sonuc: [
        "Mükemmel anı bekleme. Bugün olduğun halinle, elindeki imkanla başla; gerisi yolda şekillenir.",
        "Cesaret bulaşıcıdır; sen kendi yoluna çıktığında, başkalarına da sessizce ışık olursun.",
        "Korkunu yanına al, yine de konuş; çünkü dünya senin gerçek sesini bekliyor."
      ]
    },
    "İç Huzur": {
      titles: ["Gürültüden Uzakta", "Kendine Açılan Oda", "Zihnin Dinginliği", "Nefes Payı"],
      girisOpen: [
        "Dışarıdaki fırtınayı susturamayabilirsin ama içindeki odayı her zaman düzenli tutabilirsin.",
        "Bazen en büyük yorgunluk bedenden değil, zihnin hiç susmayan 'keşke' ve 'acaba'larından gelir.",
        "Mutluluğu hep bir sonraki hedefin arkasına sakladığımızda, bugünün nefesini kaçırırız.",
        "Her bildirime, her beklentiye yetişmeye çalışırken kendi kalbimizi en sona bırakırız."
      ],
      girisBridge: [
        "Ama hiçbir yarış, senin iç huzurundan daha pahalı değildir.",
        "Şimdi bir an dur ve sadece kendi nefesini dinle."
      ],
      gelismeCore: [
        "Kontrol edemediğin şeyleri sırtında taşımayı bıraktığında, gerçek gücünün nerede başladığını görürsün.",
        "Herkesi memnun edemezsin, her kapıyı açamazsın; ama kendi vicdanınla barışık kalabilirsin.",
        "Kendine karşı biraz daha şefkatli ol. En yakın dostuna gösterdiğin anlayışı, aynaya baktığında kendine de borçlusun."
      ],
      gelismeDepth: [
        "Huzur, sorunların yokluğu değil; sorunların ortasında içindeki dengeyi kaybetmemektir.",
        "Zihnini susturamadığın anlarda bile, kalbine 'şu an güvendeyim' diyebilmek büyük bir olgunluktur.",
        "Gereksiz yükleri bıraktığında, hayatın ne kadar sade ve taşınabilir olduğunu fark edersin."
      ],
      sonuc: [
        "Derin bir nefes al ve omuzlarını bırak. Şu an, tam burada yeniden başlamak için her şeye sahipsin.",
        "Kalbindeki ağırlığı bırak; çünkü huzur aranan değil, izin verilen bir haldir.",
        "Bugün kendine iyi davran; çünkü en uzun yolculuğu kendinle yapacaksın."
      ]
    },
    Emek: {
      titles: ["Görünmeyen İşçilik", "Damlaların Gücü", "Sessiz Disiplin", "Ustalığın Bedeli"],
      girisOpen: [
        "Büyük işlerin sırrı yetenekte değil, herkesin sıkılıp bıraktığı yerde devam edebilmekte gizlidir.",
        "Bir taşı delen şey suyun gücü değil, damlaların vazgeçmeyen sürekliliğidir.",
        "Başarı dışarıdan bir anlık parıltı gibi görünür ama ardında yıllarca süren sessiz bir işçilik vardır.",
        "Kimse kimsenin masasında bıraktığı emeği görmez; herkes sadece vitrine bakar."
      ],
      girisBridge: [
        "Ama seni ayakta tutacak olan vitrin değil, o emeğin kendisidir.",
        "Çünkü zahmetsiz gelen her şey, geldiği hızla gider."
      ],
      gelismeCore: [
        "Bugün kimse alkışlamasa da yaptığın işi özenle yap. İşine gösterdiğin saygı, kendine duyduğun saygının aynasıdır.",
        "Zorlandığın her an, becerinin genişlediği andır; kolay olan zaten herkesin yapabildiğidir.",
        "Sonuçlara değil, günlük disiplinine odaklan. Tohumu eken ve sulayan sensin; hasat kendi vaktinde mutlaka gelir."
      ],
      gelismeDepth: [
        "Küçük ama düzenli çabalar, bir gün hiç beklemediğin kapıları anahtarsız açar.",
        "Yaptığın şeye kalbini kattığında, en sıradan iş bile senin imzanı taşıyan bir esere dönüşür.",
        "Bugün yorulduğun yer, yarın en güçlü olduğun yer olacak."
      ],
      sonuc: [
        "Yaptığın işe kalbini koymaya devam et. Gerçek emek hiçbir zaman karşılıksız kalmaz.",
        "Bugün attığın dürüst bir tuğla, yarın sığınacağın sağlam bir duvar olacaktır.",
        "Devam et; çünkü ustalık, vazgeçmemeyi seçenlerin ödülüdür."
      ]
    },
    Sabır: {
      titles: ["Bekleyişin Sanatı", "Olgunlaşma Vakti", "Fırtınada Durmak", "Zamanın İnceliği"],
      girisOpen: [
        "Sabrı çoğu zaman kollarını bağlayıp zamanın geçmesini beklemek sanıyoruz.",
        "Bir şey istediğimiz anda gerçekleşmediğinde hemen kendimizden ya da yolumuzdan şüphe ediyoruz.",
        "Hızlı tüketilen her şeyin ortasında, beklemeyi bilen insan giderek azalıyor."
      ],
      girisBridge: [
        "Oysa beklemek pasifliktir, sabır ise derin bir hazırlıktır.",
        "Sabır, zamanı durdurmak değil; zamanla kavga etmeyi bırakmaktır."
      ],
      gelismeCore: [
        "Sabırlı insan, fırtına dinene kadar şikayet eden değil; fırtınanın içinde yelkenini sağlamlaştıran kişidir.",
        "Her gecikmede gizli bir koruma, her zorlukta bir öğrenme payı vardır.",
        "Aceleyle alınan kararlar anlık rahatlık verir ama sabırla olgunlaşan adımlar ömür boyu taşır."
      ],
      gelismeDepth: [
        "Öfkene değil, istikametine sadık kaldığında hiçbir engel seni yolundan çeviremez.",
        "Bazen hayatın 'şimdi değil' demesi, 'hayır' demesi değildir; sadece seni daha iyisine hazırlamasıdır."
      ],
      sonuc: [
        "Zamanı zorlama; sadece doğru yönde kalmaya devam et. Olgunlaşan her meyve tam vaktinde dalından iner.",
        "Sabrın sonu sadece beklemek değil, hazır olduğun ana dimdik varmaktır."
      ]
    },
    Değişim: {
      titles: ["Sayfayı Çevirmek", "Hafifleme Vakti", "Yeni Başlangıçlar", "Bırakabilmenin Gücü"],
      girisOpen: [
        "Tutunmak kolaydır; çünkü bildiğimiz acı, bilmediğimiz yenilikten daha güvenli gelir.",
        "Bazen artık bize iyi gelmeyen alışkanlıklara, ortamlara ya da düşüncelere sırf alıştığımız için sarılırız.",
        "Hayat sürekli akarken, aynı yerde kalarak farklı bir yarın beklemek insanı yorar."
      ],
      girisBridge: [
        "Oysa ellerin geçmişle doluyken, hayatın sana uzattığı yeniyi tutamazsın.",
        "Değişim bir kayıp değil, kendine açtığın yeni bir nefes alanıdır."
      ],
      gelismeCore: [
        "Bir sayfayı çevirmek, o sayfayı inkar etmek değildir; sadece hikayenin devam etmesine izin vermektir.",
        "Eski kimliğini bırakmaktan korkma; tırtıl da kozanın içindeki karanlıktan geçmeden kanat açamaz.",
        "Kendini yenilemeye cesaret ettiğin gün, dün seni üzen şeylerin bugün seni ne kadar büyüttüğünü görürsün."
      ],
      gelismeDepth: [
        "Bazı vedalar üzücü görünür ama aslında seni kendi gerçeğine yaklaştırır.",
        "Her son, doğru bakıldığında daha dürüst bir başlangıcın eşiğidir."
      ],
      sonuc: [
        "Bırakman gerekeni bugün bırak. Çünkü hafifleyen sadece sırtın değil, yarınların da olacak.",
        "Değişmekten korkma; sen aynı kaldığın yerde değil, dönüştüğün yerde çiçek açarsın."
      ]
    },
    İnsanlık: {
      titles: ["Küçük İyiliklerin Yankısı", "Gönül Köprüsü", "Sözün İyileştiren Gücü", "Bir Tebessümün İzi"],
      girisOpen: [
        "Dünyayı değiştirmek için büyük sahnelere, kalabalık alkışlara ihtiyacımız olduğunu sanırız.",
        "Oysa bir insanın gününü kurtaran şey çoğu zaman küçücük, samimi bir cümledir.",
        "Herkesin acele ettiği sokaklarda en çok özlediğimiz şey, gerçekten görülmek ve dinlenmektir."
      ],
      girisBridge: [
        "İyilik gösterişte değil, kimse bakmazken gösterdiğin özenin içindedir.",
        "Bir kalbe dokunmak için büyük imkanlara değil, açık bir gönüle ihtiyaç vardır."
      ],
      gelismeCore: [
        "Birinin sözünü kesmeden gerçekten dinlemek, yorgun birine 'yanındayım' diyebilmek... Bizim için beş saniye süren bir nezaket, karşımızdakinin haftalarca taşıdığı yükü hafifletebilir.",
        "Sert bir cümle kırar, ama yumuşak ve dürüst bir söz en kapalı kapıları bile aralar.",
        "İnsanlara nasıl hissettirdiğin, onlara ne verdiğinden her zaman daha uzun süre hatırlanır."
      ],
      gelismeDepth: [
        "Paylaştığın her iyi niyet, hiç bilmediğin bir yerden dolaşıp yine kendi kalbini ısıtır.",
        "Nezaket zayıflık değildir; aksine kendine hakim olabilen güçlü insanların dilidir."
      ],
      sonuc: [
        "Büyük izler bırakmak zorunda değilsin. Bugün birinin hayatına küçük bir ışık olman bile yaşamaya değer bir anlamdır.",
        "Sözünle iyileştir, bakışınla güven ver; dünya zaten böyle insanların hatırına güzel."
      ]
    },
    "Kendini Tanımak": {
      titles: ["İçerdeki Pusula", "Aynadaki Gerçek", "Kendi Hikayenin Yazarı", "Özüne Dönüş"],
      girisOpen: [
        "İnsan dışarıda pek çok şeyi öğrenir ama en geç kendi kalbinin dilini çözer.",
        "Başkalarının bizden beklediği rolleri oynarken, bazen asıl kim olduğumuzu unuturuz.",
        "Kendini tanımak bir gecede biten bir ders değil, ömür boyu süren dürüst bir sohbettir."
      ],
      girisBridge: [
        "İçindeki pusulayı bulduğunda, kalabalığın ne dediği önemini yitirir.",
        "Çünkü insan en çok kendi gerçeğiyle barıştığında güçlenir."
      ],
      gelismeCore: [
        "Seni neyin heyecanlandırdığını, neyin tükettiğini dürüstçe fark ettiğinde hayatındaki sis dağılmaya başlar.",
        "Kusurlarını saklamak yerine onları kabul ettiğinde, kimsenin seni zayıf noktanla vuramayacağını görürsün.",
        "Başkasının kopyası olarak başarılı olmaktansa, kendi özgün halinle eksik ama gerçek olmak çok daha değerlidir."
      ],
      gelismeDepth: [
        "İç sesinle dost olduğunda, yalnızlık bile korkulacak bir boşluk olmaktan çıkar.",
        "Kendi değerini kendin bildiğinde, başkalarının terazisine ihtiyaç duymazsın."
      ],
      sonuc: [
        "Kendinden kaçma, kendine yaklaş. Aradığın cevapların çoğu zaten senin içinde bekliyor.",
        "Başkasının gölgesinde yürümektense, kendi ışığını yakmayı seç."
      ]
    }
  };

  const CUES = {
    giris: [
      "Sakin, kamerayla göz teması kurarak başla...",
      "Doğal bir nefes al, samimi ve merak uyandıran bir tonla...",
      "Acele etmeden, dinleyiciyi içine çekerek başla...",
      "Yumuşak ama net bir giriş yap..."
    ],
    gelisme: [
      "Duyguyu derinleştir, önemli kelimelerde hafifçe duraksa...",
      "Ses tonunu biraz daha içten ve vurgulu hale getir...",
      "Kendi hayatından bir iz hissettirerek anlat...",
      "Enerjiyi dengeli tut, kalpten gelen bir vurgu ekle..."
    ],
    sonuc: [
      "Kararlı, sıcak ve akılda kalıcı bir kapanış yap...",
      "Son cümlede biraz yavaşla ve güvenle bitir...",
      "Hafif bir tebessümle, umut veren bir son...",
      "Net ve dingin bir kapanışla noktayı koy..."
    ]
  };

  // Anonim ve Lisanssız (Kamu Malı) Şiir Seçkisi
  const ANONYMOUS_POEMS = [
    {
      id: "poem-1",
      title: "Yolcu ve Rüzgar",
      theme: "Anonim Lirik Şiir",
      author: "Anonim",
      giris: {
        cue: "Dizeleri acele etmeden, nefesle böl...",
        text: "Bir yol uzanır dağların ardına,\nKimi iz bırakır, kimi toz olur.\nRüzgar sorar geçerken her adıma:\nNereye bu telaş, ömür bir soluktur."
      },
      gelisme: {
        cue: "Tonunu biraz derinleştir, içsel bir sorgulama gibi...",
        text: "Nice fırtınalar gördüm kıyılarda,\nKırdı dalları ama kökler kaldı.\nGözyaşı karıştı kuru topraklara,\nOradan yeniden bir bahar aldı."
      },
      sonuc: {
        cue: "Son iki dizede sesini yumuşat ve dur...",
        text: "Şimdi anladım ki varmak değilmiş,\nAsıl güzel olan yolda yürümekmiş.\nKalbinde taşıdığın o küçük ışık,\nEn karanlık geceyi bile bölermiş."
      }
    },
    {
      id: "poem-2",
      title: "İlim İlim Bilmektir (Kamu Malı)",
      theme: "Klasik Halk Hikmeti",
      author: "Yunus Emre (13. yy — Kamu Malı)",
      giris: {
        cue: "Bilge ve dingin bir sesle başla...",
        text: "İlim ilim bilmektir,\nİlim kendin bilmektir.\nSen kendini bilmezsin,\nYa nice okumaktır."
      },
      gelisme: {
        cue: "Vurguyu anlamın üzerine koy...",
        text: "Okumaktan mana ne,\nKişi Hakk'ı bilmektir.\nÇün okudun bilmezsin,\nHa bir kuru emektir."
      },
      sonuc: {
        cue: "Samimi, kalbe dokunan bir kapanış...",
        text: "Geldi geçti ömrüm benim,\nŞol yel esip geçmiş gibi.\nHele bana şöyle geldi,\nBir göz açıp yummuş gibi."
      }
    },
    {
      id: "poem-3",
      title: "Sükutun Sesi",
      theme: "Anonim Şiir",
      author: "Anonim",
      giris: {
        cue: "Fısıltıya yakın, sakin bir giriş...",
        text: "Sözün tükendiği yerde başlar asıl cümle,\nBir bakışta saklıdır söylenmeyen ne varsa.\nKalabalık sokaklarda yorulan bu gönüle,\nBir tek sessizlik iyi gelir, içten sararsa."
      },
      gelisme: {
        cue: "Duygu yoğunluğunu artır...",
        text: "Her gidenin ardından bir kapı kapanmaz,\nBazı vedalar gökyüzünü açar insana.\nAğır yükler omuzda sonsuza dek taşınmaz,\nBırakmasını bilen ulaşır kendi limanına."
      },
      sonuc: {
        cue: "Huzurlu ve net bir son...",
        text: "Dinle şimdi, rüzgar fısıldıyor adını,\nNe geçmişte kaldın, ne yarına geç kaldın.\nBu anın içinde bul hayatın tadını,\nÇünkü her yeni sabah, yeniden bir adamsın."
      }
    },
    {
      id: "poem-4",
      title: "Bana Seni Gerek Seni (Kamu Malı)",
      theme: "Klasik Tasavvuf Şiiri",
      author: "Yunus Emre (13. yy — Kamu Malı)",
      giris: {
        cue: "İçten ve akıcı bir ritimle...",
        text: "Aşkın aldı benden beni,\nBana seni gerek seni.\nBen yanarım dün ü günü,\nBana seni gerek seni."
      },
      gelisme: {
        cue: "Coşkuyu biraz yükselt...",
        text: "Ne varlığa sevinirim,\nNe yokluğa yerinirim.\nAşkın ile avunurum,\nBana seni gerek seni."
      },
      sonuc: {
        cue: "Durgun ve derin bir teslimiyetle...",
        text: "Aşkın aşıklar öldürür,\nAşk denizine daldırır.\nTecelli ile doldurur,\nBana seni gerek seni."
      }
    },
    {
      id: "poem-5",
      title: "Bir Pencere Aç",
      theme: "Anonim Modern Dize",
      author: "Anonim",
      giris: {
        cue: "Umutlu ve taze bir tonla...",
        text: "Karanlık odada oturup küsme güneşe,\nPerdeyi aralayan el senin elin.\nDün biten her şey karıştı artık ateşe,\nBugün yeniden başlar senin devrin."
      },
      gelisme: {
        cue: "Tempo biraz hızlansın, kararlılık hissettir...",
        text: "Korkma düşmekten, toprak seni tanır,\nHer yağmurdan sonra yeniden yeşerirsin.\nİnsan kendini kaybettiği yerde sanır,\nOysa tam orada kendini keşfedersin."
      },
      sonuc: {
        cue: "Gülümseyerek ve güçlü bitir...",
        text: "Aç pencereyi, bırak dolsun taze rüzgar,\nSenin hikayen henüz yeni başlıyor.\nİçinde sönmemiş kocaman bir umut var,\nVe her yeni adım yarını aydınlatıyor."
      }
    },
    {
      id: "poem-6",
      title: "Gönül Dağı (Anonim Deyiş)",
      theme: "Anonim Halk Şiiri",
      author: "Anonim",
      giris: {
        cue: "Halk ozanı edasıyla, yanık ve içten...",
        text: "Dumanlı dağların başı,\nDinmez gözümün yaşı.\nGurbet elde yalnız kaldım,\nDostum oldu dağlar taşı."
      },
      gelisme: {
        cue: "Sesi biraz daha aç, özlemi hissettir...",
        text: "Yol verin geçeyim şu yüce dağdan,\nHaber getirin o nazlı bağdan.\nİnsan sevdiğini unutmaz imiş,\nZaman geçse bile solmazmış çağdan."
      },
      sonuc: {
        cue: "Yavaşlayarak, dokunaklı bir kapanış...",
        text: "Bir selam saldım seher yeliyle,\nGönül bağlanır mı elin diliyle.\nSabır taşını da çatlattı hasret,\nKavuşur sevenler kendi eliyle."
      }
    }
  ];

  let lastLessonTheme = "";
  let lastPoemIndex = -1;
  let generatedCount = 0;

  function loadSeenSignatures() {
    try {
      return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveSeenSignature(sig) {
    try {
      const list = loadSeenSignatures();
      list.push(sig);
      // Son 80 kombinasyonu hatırla
      localStorage.setItem(SEEN_KEY, JSON.stringify(list.slice(-80)));
    } catch {}
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickIndex(arr) {
    return Math.floor(Math.random() * arr.length);
  }

  /**
   * Her çağrıda tekrarsız, farklı kombinasyonlarla yeni anonim hayat dersi üretir.
   */
  function nextLifeLesson(forceGenerate = false, themeFilter = "Tümü") {
    const themes = Object.keys(DYNAMIC_POOLS);
    const seen = new Set(loadSeenSignatures());

    // İlk açılışta kürasyon havuzundan bir ders seç, sonraki her Değiştir'de taze üretim yap
    if (!forceGenerate && generatedCount === 0) {
      const filtered =
        themeFilter === "Tümü"
          ? LIFE_LESSONS
          : LIFE_LESSONS.filter((l) => l.theme === themeFilter);
      if (filtered.length > 0) {
        const chosen = pickRandom(filtered);
        generatedCount++;
        lastLessonTheme = chosen.theme;
        return { ...chosen, isGenerated: false };
      }
    }

    // Tema seçimi (Tümü ise bir önceki temadan farklı bir tema tercih et)
    let chosenTheme = themeFilter;
    if (themeFilter === "Tümü" || !DYNAMIC_POOLS[themeFilter]) {
      const candidates = themes.filter((t) => t !== lastLessonTheme);
      chosenTheme = pickRandom(candidates.length > 0 ? candidates : themes);
    }
    lastLessonTheme = chosenTheme;

    const pool = DYNAMIC_POOLS[chosenTheme];
    const quatrains = THEME_QUATRAINS[chosenTheme] || THEME_QUATRAINS.Zaman;

    // Tekrar etmeyen kombinasyon bulana kadar birkaç kez dene
    let g1 = 0, g2 = 0, d1 = 0, d2 = 0, q1 = 0, sig = "";
    for (let attempt = 0; attempt < 15; attempt++) {
      g1 = pickIndex(pool.girisOpen);
      g2 = pickIndex(pool.girisBridge);
      d1 = pickIndex(pool.gelismeCore);
      d2 = pickIndex(pool.gelismeDepth);
      q1 = pickIndex(quatrains);
      sig = `${chosenTheme}:${g1}-${g2}-${d1}-${d2}-${q1}`;
      if (!seen.has(sig)) break;
    }

    saveSeenSignature(sig);
    generatedCount++;

    const title = pickRandom(pool.titles);
    const chosenQuatrain = quatrains[q1];
    return {
      id: `gen-${Date.now()}-${generatedCount}`,
      title,
      theme: chosenTheme,
      author: "Anonim · Güncel Üretim",
      isGenerated: true,
      giris: {
        cue: pickRandom(CUES.giris),
        text: `${pool.girisOpen[g1]} ${pool.girisBridge[g2]}`
      },
      gelisme: {
        cue: pickRandom(CUES.gelisme),
        text: `${pool.gelismeCore[d1]} ${pool.gelismeDepth[d2]}`
      },
      siir: {
        intro: pickRandom(POEM_INTROS),
        text: chosenQuatrain.poem
      },
      sonuc: {
        cue: pickRandom(CUES.sonuc),
        text: chosenQuatrain.takeaway
      }
    };
  }

  function nextPoem() {
    let idx = Math.floor(Math.random() * ANONYMOUS_POEMS.length);
    if (ANONYMOUS_POEMS.length > 1 && idx === lastPoemIndex) {
      idx = (idx + 1) % ANONYMOUS_POEMS.length;
    }
    lastPoemIndex = idx;
    return { ...ANONYMOUS_POEMS[idx] };
  }

  function getThemes() {
    return ["Tümü", ...Object.keys(DYNAMIC_POOLS)];
  }

  return {
    LIFE_LESSONS,
    ANONYMOUS_POEMS,
    nextLifeLesson,
    nextPoem,
    getThemes
  };
})();
