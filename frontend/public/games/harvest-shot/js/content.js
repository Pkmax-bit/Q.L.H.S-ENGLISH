// PROTOTYPE - Harvest Shot content data
(function (global) {
  const FILL_STAGES = [
    {
      id: "f1", title: "Màn 1 — Animals", reward: 40,
      questions: [
        { q: "A ___ says meow.", a: "cat", wrong: ["dog", "bird", "fish"], vi: "Con mèo kêu meo meo.", hint: "/kæt/" },
        { q: "A ___ barks.", a: "dog", wrong: ["cat", "cow", "pig"], vi: "Con chó sủa.", hint: "/dɒɡ/" },
        { q: "A ___ can fly.", a: "bird", wrong: ["fish", "frog", "cat"], vi: "Con chim biết bay.", hint: "/bɜːd/" },
        { q: "A ___ swims in water.", a: "fish", wrong: ["bird", "dog", "lion"], vi: "Con cá bơi dưới nước.", hint: "/fɪʃ/" },
        { q: "A ___ is big and gray.", a: "elephant", wrong: ["mouse", "cat", "bird"], vi: "Con voi to và có màu xám.", hint: "/ˈelɪfənt/" },
        { q: "A ___ has a long neck.", a: "giraffe", wrong: ["zebra", "horse", "bear"], vi: "Con hươu cao cổ có cái cổ dài.", hint: "/dʒɪˈrɑːf/" },
        { q: "A ___ likes honey.", a: "bear", wrong: ["wolf", "fox", "duck"], vi: "Con gấu thích mật ong.", hint: "/beə/" },
        { q: "A ___ says moo.", a: "cow", wrong: ["pig", "sheep", "goat"], vi: "Con bò kêu ụm bò.", hint: "/kaʊ/" },
        { q: "A ___ hops.", a: "rabbit", wrong: ["turtle", "snake", "owl"], vi: "Con thỏ nhảy lò cò.", hint: "/ˈræbɪt/" },
        { q: "A ___ has black and white stripes.", a: "zebra", wrong: ["lion", "tiger", "horse"], vi: "Con ngựa vằn có sọc đen trắng.", hint: "/ˈzebrə/" },
      ],
    },
    {
      id: "f2", title: "Màn 2 — Colors & things", reward: 45,
      questions: [
        { q: "The sky is ___.", a: "blue", wrong: ["red", "green", "black"], vi: "Bầu trời màu xanh dương.", hint: "/bluː/" },
        { q: "Grass is ___.", a: "green", wrong: ["blue", "yellow", "pink"], vi: "Cỏ màu xanh lá.", hint: "/ɡriːn/" },
        { q: "The sun is ___.", a: "yellow", wrong: ["purple", "gray", "brown"], vi: "Mặt trời màu vàng.", hint: "/ˈjeləʊ/" },
        { q: "A stop sign is ___.", a: "red", wrong: ["blue", "green", "white"], vi: "Biển báo dừng màu đỏ.", hint: "/red/" },
        { q: "Snow is ___.", a: "white", wrong: ["black", "orange", "blue"], vi: "Tuyết màu trắng.", hint: "/waɪt/" },
        { q: "I write with a ___.", a: "pen", wrong: ["cup", "book", "bag"], vi: "Tôi viết bằng bút.", hint: "/pen/" },
        { q: "I sit on a ___.", a: "chair", wrong: ["table", "door", "window"], vi: "Tôi ngồi trên ghế.", hint: "/tʃeə/" },
        { q: "I open a ___.", a: "door", wrong: ["wall", "floor", "roof"], vi: "Tôi mở cửa.", hint: "/dɔː/" },
        { q: "I drink from a ___.", a: "cup", wrong: ["book", "hat", "ball"], vi: "Tôi uống bằng cốc.", hint: "/kʌp/" },
        { q: "I read a ___.", a: "book", wrong: ["sock", "plate", "shoe"], vi: "Tôi đọc sách.", hint: "/bʊk/" },
      ],
    },
    {
      id: "f3", title: "Màn 3 — School", reward: 50,
      questions: [
        { q: "I go to ___ every day.", a: "school", wrong: ["beach", "market", "cinema"], vi: "Tôi đến trường mỗi ngày.", hint: "/skuːl/" },
        { q: "A ___ teaches students.", a: "teacher", wrong: ["doctor", "driver", "cook"], vi: "Giáo viên dạy học sinh.", hint: "/ˈtiːtʃə/" },
        { q: "I write in my ___.", a: "notebook", wrong: ["backpack", "eraser", "pencil"], vi: "Tôi viết vào vở.", hint: "/ˈnəʊtbʊk/" },
        { q: "Two plus two equals ___.", a: "four", wrong: ["five", "three", "nine"], vi: "Hai cộng hai bằng bốn.", hint: "/fɔː/" },
        { q: "We eat lunch at ___.", a: "noon", wrong: ["midnight", "dawn", "evening"], vi: "Chúng tôi ăn trưa lúc 12 giờ trưa.", hint: "/nuːn/" },
        { q: "Please open your ___.", a: "book", wrong: ["shoe", "window", "bag"], vi: "Hãy mở sách của bạn ra.", hint: "/bʊk/" },
        { q: "A ___ has many word meanings.", a: "dictionary", wrong: ["calendar", "notebook", "ruler"], vi: "Từ điển có nghĩa của rất nhiều từ.", hint: "/ˈdɪkʃənri/" },
        { q: "Raise your ___ to answer.", a: "hand", wrong: ["foot", "head", "arm"], vi: "Hãy giơ tay để trả lời.", hint: "/hænd/" },
        { q: "Class starts at ___ o'clock.", a: "eight", wrong: ["seven", "nine", "ten"], vi: "Lớp học bắt đầu lúc tám giờ.", hint: "/eɪt/" },
        { q: "I use a ___ to draw a straight line.", a: "ruler", wrong: ["eraser", "crayon", "glue"], vi: "Tôi dùng thước kẻ để kẻ đường thẳng.", hint: "/ˈruːlə/" },
      ],
    },
    {
      id: "f4", title: "Màn 4 — Verbs", reward: 55,
      questions: [
        { q: "I ___ water every day.", a: "drink", wrong: ["eat", "sleep", "run"], vi: "Tôi uống nước mỗi ngày.", hint: "/drɪŋk/" },
        { q: "Birds can ___.", a: "fly", wrong: ["swim", "drive", "write"], vi: "Chim biết bay.", hint: "/flaɪ/" },
        { q: "I ___ my teeth in the morning.", a: "brush", wrong: ["wash", "kick", "cook"], vi: "Tôi đánh răng vào buổi sáng.", hint: "/brʌʃ/" },
        { q: "Please ___ the door.", a: "close", wrong: ["open", "eat", "sing"], vi: "Hãy đóng cửa lại.", hint: "/kləʊz/" },
        { q: "Babies ___ when they are hungry.", a: "cry", wrong: ["laugh", "sleep", "walk"], vi: "Em bé khóc khi đói.", hint: "/kraɪ/" },
        { q: "We ___ football on Sunday.", a: "play", wrong: ["watch", "cook", "read"], vi: "Chúng tôi chơi bóng đá vào Chủ nhật.", hint: "/pleɪ/" },
        { q: "I ___ English at school.", a: "learn", wrong: ["teach", "forget", "sing"], vi: "Tôi học tiếng Anh ở trường.", hint: "/lɜːn/" },
        { q: "Fish ___ in the river.", a: "swim", wrong: ["fly", "climb", "run"], vi: "Cá bơi dưới sông.", hint: "/swɪm/" },
        { q: "I ___ my homework after school.", a: "do", wrong: ["make", "play", "sleep"], vi: "Tôi làm bài tập về nhà sau giờ học.", hint: "/duː/" },
        { q: "We ___ to music.", a: "listen", wrong: ["look", "speak", "write"], vi: "Chúng tôi nghe nhạc.", hint: "/ˈlɪsn/" },
      ],
    },
    {
      id: "f5", title: "Màn 5 — Daily English", reward: 60,
      questions: [
        { q: "Good ___! (morning greeting)", a: "morning", wrong: ["night", "evening", "afternoon"], vi: "Chào buổi sáng!", hint: "/ˈmɔːnɪŋ/" },
        { q: "How ___ you?", a: "are", wrong: ["is", "am", "be"], vi: "Bạn khỏe không?", hint: "/ɑː/" },
        { q: "I am ___ to meet you.", a: "happy", wrong: ["sad", "angry", "tired"], vi: "Tôi rất vui được gặp bạn.", hint: "/ˈhæpi/" },
        { q: "Where ___ you live?", a: "do", wrong: ["does", "is", "are"], vi: "Bạn sống ở đâu?", hint: "/duː/" },
        { q: "She ___ a student.", a: "is", wrong: ["are", "am", "be"], vi: "Cô ấy là học sinh.", hint: "/ɪz/" },
        { q: "This is ___ book.", a: "my", wrong: ["me", "I", "mine"], vi: "Đây là quyển sách của tôi.", hint: "/maɪ/" },
        { q: "They ___ playing outside.", a: "are", wrong: ["is", "am", "be"], vi: "Họ đang chơi ở bên ngoài.", hint: "/ɑː/" },
        { q: "I have ___ apple.", a: "an", wrong: ["a", "the", "some"], vi: "Tôi có một quả táo.", hint: "/æn/" },
        { q: "He ___ to school by bus.", a: "goes", wrong: ["go", "going", "gone"], vi: "Anh ấy đến trường bằng xe buýt.", hint: "/ɡəʊz/" },
        { q: "Thank you ___ much.", a: "very", wrong: ["many", "more", "too"], vi: "Cảm ơn bạn rất nhiều.", hint: "/ˈveri/" },
      ],
    },
    {
      id: "f6", title: "Màn 6 — Family & home", reward: 65,
      questions: [
        { q: "My mother's mother is my ___.", a: "grandmother", wrong: ["aunt", "sister", "cousin"], vi: "Mẹ của mẹ tôi là bà ngoại tôi.", hint: "/ˈɡrænmʌðə/" },
        { q: "I sleep in my ___.", a: "bedroom", wrong: ["kitchen", "garden", "garage"], vi: "Tôi ngủ trong phòng ngủ của mình.", hint: "/ˈbedruːm/" },
        { q: "We cook food in the ___.", a: "kitchen", wrong: ["bathroom", "bedroom", "attic"], vi: "Chúng tôi nấu ăn trong nhà bếp.", hint: "/ˈkɪtʃɪn/" },
        { q: "My father is my mom's ___.", a: "husband", wrong: ["brother", "uncle", "son"], vi: "Bố tôi là chồng của mẹ tôi.", hint: "/ˈhʌzbənd/" },
        { q: "A young boy in the family is a ___.", a: "son", wrong: ["daughter", "uncle", "niece"], vi: "Bé trai trong gia đình là con trai.", hint: "/sʌn/" },
        { q: "We watch TV in the ___ room.", a: "living", wrong: ["washing", "parking", "cooking"], vi: "Chúng tôi xem TV ở phòng khách.", hint: "/ˈlɪvɪŋ/" },
        { q: "Please wash your hands in the ___.", a: "bathroom", wrong: ["bedroom", "garage", "balcony"], vi: "Hãy rửa tay trong phòng tắm.", hint: "/ˈbɑːθruːm/" },
        { q: "My uncle's child is my ___.", a: "cousin", wrong: ["nephew", "niece", "brother"], vi: "Con của chú tôi là anh chị em họ của tôi.", hint: "/ˈkʌzn/" },
        { q: "We enter the house through the ___.", a: "door", wrong: ["window", "roof", "floor"], vi: "Chúng ta vào nhà qua cửa ra vào.", hint: "/dɔː/" },
        { q: "At night the house needs a ___.", a: "light", wrong: ["cloud", "stone", "leaf"], vi: "Ban đêm, ngôi nhà cần có đèn.", hint: "/laɪt/" },
      ],
    },
    {
      id: "f7", title: "Màn 7 — Weather & travel", reward: 70,
      questions: [
        { q: "Take an umbrella. It is ___.", a: "raining", wrong: ["sunny", "windy", "snowing"], vi: "Hãy mang ô theo. Trời đang mưa.", hint: "/ˈreɪnɪŋ/" },
        { q: "The ___ is shining today.", a: "sun", wrong: ["moon", "rain", "fog"], vi: "Hôm nay mặt trời chiếu sáng.", hint: "/sʌn/" },
        { q: "I go to work by ___.", a: "bus", wrong: ["bed", "book", "box"], vi: "Tôi đi làm bằng xe buýt.", hint: "/bʌs/" },
        { q: "Planes ___ in the sky.", a: "fly", wrong: ["swim", "drive", "crawl"], vi: "Máy bay bay trên bầu trời.", hint: "/flaɪ/" },
        { q: "A place to wait for a train is a ___.", a: "station", wrong: ["kitchen", "garden", "closet"], vi: "Nơi để chờ tàu là nhà ga.", hint: "/ˈsteɪʃn/" },
        { q: "Wear a coat. It is very ___.", a: "cold", wrong: ["hot", "warm", "mild"], vi: "Hãy mặc áo khoác. Trời rất lạnh.", hint: "/kəʊld/" },
        { q: "We ___ our bags before the trip.", a: "pack", wrong: ["paint", "plant", "push"], vi: "Chúng tôi xếp hành lý trước chuyến đi.", hint: "/pæk/" },
        { q: "The map helps us find the ___.", a: "way", wrong: ["why", "who", "when"], vi: "Bản đồ giúp chúng ta tìm đường.", hint: "/weɪ/" },
        { q: "A ticket is needed to ___ the train.", a: "ride", wrong: ["write", "read", "rest"], vi: "Cần có vé để đi tàu.", hint: "/raɪd/" },
        { q: "See you ___! (when leaving)", a: "later", wrong: ["early", "never", "yesterday"], vi: "Hẹn gặp lại sau! (khi tạm biệt)", hint: "/ˈleɪtə/" },
      ],
    },
  ];

  const VOCAB_STAGES = [
    { id: "v1", title: "Màn 1 — Short words", reward: 40, words: [
      { w: "CAT", vi: "con mèo", ipa: "/kæt/" }, { w: "DOG", vi: "con chó", ipa: "/dɒɡ/" },
      { w: "SUN", vi: "mặt trời", ipa: "/sʌn/" }, { w: "BED", vi: "giường", ipa: "/bed/" },
      { w: "HAT", vi: "mũ", ipa: "/hæt/" }, { w: "CUP", vi: "cốc", ipa: "/kʌp/" },
      { w: "PEN", vi: "bút", ipa: "/pen/" }, { w: "BUS", vi: "xe buýt", ipa: "/bʌs/" },
      { w: "MAP", vi: "bản đồ", ipa: "/mæp/" }, { w: "KEY", vi: "chìa khóa", ipa: "/kiː/" },
    ]},
    { id: "v2", title: "Màn 2 — Farm words", reward: 45, words: [
      { w: "FARM", vi: "nông trại", ipa: "/fɑːm/" }, { w: "SEED", vi: "hạt giống", ipa: "/siːd/" },
      { w: "CORN", vi: "ngô", ipa: "/kɔːn/" }, { w: "TREE", vi: "cây", ipa: "/triː/" },
      { w: "SOIL", vi: "đất", ipa: "/sɔɪl/" }, { w: "RAIN", vi: "mưa", ipa: "/reɪn/" },
      { w: "GOAT", vi: "dê", ipa: "/ɡəʊt/" }, { w: "HEN", vi: "gà mái", ipa: "/hen/" },
      { w: "BARN", vi: "nhà kho", ipa: "/bɑːn/" }, { w: "HAY", vi: "cỏ khô", ipa: "/heɪ/" },
    ]},
    { id: "v3", title: "Màn 3 — Food", reward: 50, words: [
      { w: "RICE", vi: "gạo/cơm", ipa: "/raɪs/" }, { w: "MILK", vi: "sữa", ipa: "/mɪlk/" },
      { w: "CAKE", vi: "bánh ngọt", ipa: "/keɪk/" }, { w: "SOUP", vi: "súp", ipa: "/suːp/" },
      { w: "FISH", vi: "cá", ipa: "/fɪʃ/" }, { w: "MEAT", vi: "thịt", ipa: "/miːt/" },
      { w: "BREAD", vi: "bánh mì", ipa: "/bred/" }, { w: "APPLE", vi: "táo", ipa: "/ˈæpl/" },
      { w: "GRAPE", vi: "nho", ipa: "/ɡreɪp/" }, { w: "LEMON", vi: "chanh", ipa: "/ˈlemən/" },
    ]},
    { id: "v4", title: "Màn 4 — School words", reward: 55, words: [
      { w: "BOOK", vi: "sách", ipa: "/bʊk/" }, { w: "DESK", vi: "bàn học", ipa: "/desk/" },
      { w: "CLASS", vi: "lớp học", ipa: "/klɑːs/" }, { w: "PENCIL", vi: "bút chì", ipa: "/ˈpensl/" },
      { w: "PAPER", vi: "giấy", ipa: "/ˈpeɪpə/" }, { w: "RULER", vi: "thước kẻ", ipa: "/ˈruːlə/" },
      { w: "BOARD", vi: "bảng", ipa: "/bɔːd/" }, { w: "STUDY", vi: "học bài", ipa: "/ˈstʌdi/" },
      { w: "WRITE", vi: "viết", ipa: "/raɪt/" }, { w: "READ", vi: "đọc", ipa: "/riːd/" },
    ]},
    { id: "v5", title: "Màn 5 — Action verbs", reward: 60, words: [
      { w: "JUMP", vi: "nhảy", ipa: "/dʒʌmp/" }, { w: "WALK", vi: "đi bộ", ipa: "/wɔːk/" },
      { w: "RUN", vi: "chạy", ipa: "/rʌn/" }, { w: "COOK", vi: "nấu ăn", ipa: "/kʊk/" },
      { w: "WASH", vi: "rửa", ipa: "/wɒʃ/" }, { w: "OPEN", vi: "mở", ipa: "/ˈəʊpən/" },
      { w: "CLOSE", vi: "đóng", ipa: "/kləʊz/" }, { w: "HELP", vi: "giúp đỡ", ipa: "/help/" },
      { w: "LEARN", vi: "học", ipa: "/lɜːn/" }, { w: "SHOOT", vi: "bắn", ipa: "/ʃuːt/" },
    ]},
    { id: "v6", title: "Màn 6 — Nature", reward: 65, words: [
      { w: "RIVER", vi: "sông", ipa: "/ˈrɪvə/" }, { w: "CLOUD", vi: "đám mây", ipa: "/klaʊd/" },
      { w: "STONE", vi: "viên đá", ipa: "/stəʊn/" }, { w: "LEAF", vi: "lá cây", ipa: "/liːf/" },
      { w: "WIND", vi: "gió", ipa: "/wɪnd/" }, { w: "LAKE", vi: "hồ", ipa: "/leɪk/" },
      { w: "HILL", vi: "đồi", ipa: "/hɪl/" }, { w: "BIRD", vi: "chim", ipa: "/bɜːd/" },
      { w: "FROG", vi: "ếch", ipa: "/frɒɡ/" }, { w: "BEE", vi: "ong", ipa: "/biː/" },
    ]},
    { id: "v7", title: "Màn 7 — Feelings", reward: 70, words: [
      { w: "HAPPY", vi: "vui vẻ", ipa: "/ˈhæpi/" }, { w: "TIRED", vi: "mệt", ipa: "/ˈtaɪəd/" },
      { w: "BRAVE", vi: "dũng cảm", ipa: "/breɪv/" }, { w: "KIND", vi: "tử tế", ipa: "/kaɪnd/" },
      { w: "PROUD", vi: "tự hào", ipa: "/praʊd/" }, { w: "CALM", vi: "bình tĩnh", ipa: "/kɑːm/" },
      { w: "ANGRY", vi: "tức giận", ipa: "/ˈæŋɡri/" }, { w: "SCARED", vi: "sợ hãi", ipa: "/skeəd/" },
      { w: "FUNNY", vi: "buồn cười", ipa: "/ˈfʌni/" }, { w: "SMART", vi: "thông minh", ipa: "/smɑːt/" },
    ]},
  ];

  const BOSS_DEFS = [
    {
      id: "b1", name: "Word Worm", unlockNeed: 6, hp: 5, playerHp: 3, mode: "fill_burst",
      rewardCrop: "corn", rewardSeeds: 3,
      questions: [
        { q: "The opposite of hot is ___.", a: "cold", wrong: ["warm", "cool", "heat"], vi: "Trái nghĩa của nóng là lạnh.", hint: "/kəʊld/" },
        { q: "A baby cat is a ___.", a: "kitten", wrong: ["puppy", "cub", "calf"], vi: "Mèo còn nhỏ gọi là mèo con.", hint: "/ˈkɪtn/" },
        { q: "We sleep at ___.", a: "night", wrong: ["noon", "morning", "dawn"], vi: "Chúng ta ngủ vào ban đêm.", hint: "/naɪt/" },
        { q: "Bread is made from ___.", a: "flour", wrong: ["flower", "sugar", "salt"], vi: "Bánh mì được làm từ bột mì.", hint: "/ˈflaʊə/" },
        { q: "The ___ shines at night.", a: "moon", wrong: ["sun", "star", "cloud"], vi: "Mặt trăng tỏa sáng vào ban đêm.", hint: "/muːn/" },
      ],
    },
    {
      id: "b2", name: "Grammar Golem", unlockNeed: "b1", hp: 8, playerHp: 3, mode: "shield_fill",
      rewardCrops: ["tomato", "sunflower"], rewardSeeds: 2,
      questions: [
        { q: "She ___ to school every day.", a: "goes", wrong: ["go", "going", "gone"], vi: "Cô ấy đến trường mỗi ngày.", hint: "Ngôi 3 số ít" },
        { q: "There ___ two apples.", a: "are", wrong: ["is", "am", "be"], vi: "Có hai quả táo.", hint: "số nhiều" },
        { q: "I have ___ umbrella.", a: "an", wrong: ["a", "the", "some"], vi: "Tôi có một chiếc ô.", hint: "nguyên âm" },
        { q: "He is ___ than me.", a: "taller", wrong: ["tall", "tallest", "more tall"], vi: "Anh ấy cao hơn tôi.", hint: "so sánh hơn" },
        { q: "They ___ playing now.", a: "are", wrong: ["is", "am", "be"], vi: "Bây giờ họ đang chơi.", hint: "hiện tại tiếp diễn" },
        { q: "Don't ___ late!", a: "be", wrong: ["is", "are", "am"], vi: "Đừng đến muộn!", hint: "câu mệnh lệnh" },
        { q: "This book is ___.", a: "mine", wrong: ["my", "me", "I"], vi: "Cuốn sách này là của tôi.", hint: "đại từ sở hữu" },
        { q: "We ___ finished yet.", a: "haven't", wrong: ["hasn't", "didn't", "isn't"], vi: "Chúng tôi vẫn chưa làm xong.", hint: "hiện tại hoàn thành" },
      ],
    },
    {
      id: "b3", name: "Lexicon Dragon", unlockNeed: "b2", hp: 6, playerHp: 4, mode: "vocab_rush",
      rewardCrop: "crystal", rewardSeeds: 2,
      words: [
        { w: "HARVEST", vi: "thu hoạch", ipa: "/ˈhɑːvɪst/" },
        { w: "GARDEN", vi: "khu vườn", ipa: "/ˈɡɑːdn/" },
        { w: "ENGLISH", vi: "tiếng Anh", ipa: "/ˈɪŋɡlɪʃ/" },
        { w: "VICTORY", vi: "chiến thắng", ipa: "/ˈvɪktəri/" },
        { w: "DRAGON", vi: "rồng", ipa: "/ˈdræɡən/" },
        { w: "CRYSTAL", vi: "pha lê", ipa: "/ˈkrɪstl/" },
      ],
    },
  ];

  const SEASONS = [
    { id: "spring", name: "Xuân", perk: "cây lớn nhanh hơn", color: "#7ecf6a", sky: 0x9fd4ff, ground: 0x76b552, plot: 0x8a5a36, hemi: 0xe8ffe8, sun: 0xfff2d0, sunIntensity: 1.15, growMul: 1.1, payoutMul: 1, vipMul: 1, fog: 0x9fd4ff, fogNear: 22, fogFar: 58, particle: "petal", ambientGain: 0.35 },
    { id: "summer", name: "Hạ", perk: "bán cây được giá hơn", color: "#ffe566", sky: 0x5eb0ff, ground: 0x84b848, plot: 0x94613a, hemi: 0xfff8e0, sun: 0xffe8a0, sunIntensity: 1.35, growMul: 1, payoutMul: 1.1, vipMul: 1, fog: 0x5eb0ff, fogNear: 28, fogFar: 65, particle: "dust", ambientGain: 0.4 },
    { id: "autumn", name: "Thu", perk: "cây ★ bán được giá hơn", color: "#ff9a3c", sky: 0xffc98a, ground: 0xb5a04c, plot: 0x855230, hemi: 0xffe0c0, sun: 0xffc080, sunIntensity: 1.0, growMul: 1, payoutMul: 1, vipMul: 1.15, fog: 0xffc98a, fogNear: 18, fogFar: 50, particle: "leaf", ambientGain: 0.3 },
    { id: "winter", name: "Đông", perk: "cây lớn chậm, bán giá cao hơn một chút", color: "#c8e0ff", sky: 0xc8d8ea, ground: 0xc0d0c8, plot: 0x8a6a4e, hemi: 0xe8f0ff, sun: 0xe8f0ff, sunIntensity: 0.75, growMul: 0.75, payoutMul: 1.05, vipMul: 1, fog: 0xc8d8ea, fogNear: 14, fogFar: 45, particle: "snow", ambientGain: 0.25 },
    { id: "rain", name: "Mùa mưa", perk: "cây lớn nhanh hơn một chút", color: "#5a8aaa", sky: 0x5a7088, ground: 0x5a9a55, plot: 0x7a5233, hemi: 0xa0b0c0, sun: 0xb0c0d0, sunIntensity: 0.55, growMul: 1.05, payoutMul: 1, vipMul: 1, fog: 0x5a7088, fogNear: 10, fogFar: 40, particle: "rain", ambientGain: 0.45 },
    { id: "festival", name: "Lễ hội", perk: "thu hoạch hay rơi thêm hạt", color: "#ff6ad5", sky: 0x2a1a4a, ground: 0x5f9a50, plot: 0x93603f, hemi: 0xffd0f0, sun: 0xffa0e0, sunIntensity: 0.9, growMul: 1, payoutMul: 1, vipMul: 1, fog: 0x3a2a5a, fogNear: 16, fogFar: 48, particle: "spark", seedBonusChance: 0.35, ambientGain: 0.5 },
  ];

  const CROPS = {
    fast: { id: "fast", en: "Pepper", ipa: "/ˈpepə/", label: "Ớt", growMs: 4000, coins: 8, vip: false, shop: 15, pack: 3, color: 0xe74c3c },
    slow: { id: "slow", en: "Pumpkin", ipa: "/ˈpʌmpkɪn/", label: "Bí ngô", growMs: 8000, coins: 20, vip: false, shop: 25, pack: 2, color: 0xe67e22 },
    carrot: { id: "carrot", en: "Carrot", ipa: "/ˈkærət/", label: "Cà rốt", growMs: 5000, coins: 12, vip: false, shop: 18, pack: 3, color: 0xe67e22 },
    wheat: { id: "wheat", en: "Wheat", ipa: "/wiːt/", label: "Lúa", growMs: 6500, coins: 14, vip: false, shop: 20, pack: 4, color: 0xf4d03f },
    berry: { id: "berry", en: "Berry", ipa: "/ˈberi/", label: "Dâu", growMs: 4500, coins: 11, vip: false, shop: 16, pack: 3, color: 0xc0392b },
    cabbage: { id: "cabbage", en: "Cabbage", ipa: "/ˈkæbɪdʒ/", label: "Bắp cải", growMs: 7000, coins: 16, vip: false, shop: 22, pack: 2, color: 0x58d68d },
    melon: { id: "melon", en: "Melon", ipa: "/ˈmelən/", label: "Dưa", growMs: 9000, coins: 28, vip: false, shop: 32, pack: 2, color: 0x27ae60 },
    corn: { id: "corn", en: "Corn", ipa: "/kɔːn/", label: "Ngô ★", growMs: 6000, coins: 35, vip: true, shop: 40, pack: 1, color: 0xf1c40f },
    tomato: { id: "tomato", en: "Tomato", ipa: "/təˈmɑːtəʊ/", label: "Cà ★", growMs: 5500, coins: 40, vip: true, shop: 45, pack: 1, color: 0xe74c3c },
    sunflower: { id: "sunflower", en: "Sunflower", ipa: "/ˈsʌnflaʊə/", label: "Hướng dương ★", growMs: 7000, coins: 45, vip: true, shop: 50, pack: 1, color: 0xf39c12 },
    grape: { id: "grape", en: "Grape", ipa: "/ɡreɪp/", label: "Nho ★", growMs: 6500, coins: 50, vip: true, shop: 55, pack: 1, color: 0x8e44ad },
    moon: { id: "moon", en: "Moonflower", ipa: "/ˈmuːnflaʊə/", label: "Hoa trăng ★", growMs: 8000, coins: 70, vip: true, shop: 75, pack: 1, color: 0x85c1e9 },
    crystal: { id: "crystal", en: "Crystal", ipa: "/ˈkrɪstl/", label: "Pha lê ★", growMs: 9000, coins: 80, vip: true, shop: 0, pack: 1, color: 0x9b59ff },
  };

  global.HS_CONTENT = {
    FILL_STAGES, VOCAB_STAGES, BOSS_DEFS, SEASONS, CROPS,
    NORMAL_CROPS: ["fast", "slow", "carrot", "wheat", "berry", "cabbage", "melon"],
    VIP_CROPS: ["corn", "tomato", "sunflower", "grape", "moon", "crystal"],
    VIP_COLS: 2, VIP_ROWS: 3, VIP_SPACING: 2.2,
    VIP_ORIGIN: { x: 7.2, y: 0, z: -6.2 },
    COLS: 3, SPACING: 2.4, MAX_ROWS: 5,
  };
})(typeof window !== "undefined" ? window : globalThis);
