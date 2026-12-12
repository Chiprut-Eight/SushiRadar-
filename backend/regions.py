import re
import unicodedata
from typing import Optional

REGIONS: dict[str, str] = {
    # הצפון (North)
    "חיפה": "north", "haifa": "north",
    "נשר": "north", "nesher": "north",
    "טירת כרמל": "north", "טירת הכרמל": "north", "tirat carmel": "north",
    "עתלית": "north", "atlit": "north",
    "קריות": "north", "krayot": "north",
    "קרית אתא": "north", "קריית אתא": "north", "kiryat ata": "north",
    "קרית ביאליק": "north", "קריית ביאליק": "north", "kiryat bialik": "north",
    "קרית מוצקין": "north", "קריית מוצקין": "north", "kiryat motzkin": "north",
    "קרית ים": "north", "קריית ים": "north", "kiryat yam": "north",
    "קרית חיים": "north", "קריית חיים": "north", "kiryat haim": "north",
    "קרית טבעון": "north", "קריית טבעון": "north", "טבעון": "north", "kiryat tivon": "north",
    "רמת ישי": "north", "ramat yishai": "north",
    "כפר ברוך": "north", "kfar baruch": "north",
    "יקנעם": "north", "יקנעם עילית": "north", "yokneam": "north", "yokneam illit": "north",
    "נצרת": "north", "nazareth": "north", "נוף הגליל": "north", "נצרת עילית": "north", "nof hagalil": "north",
    "מגדל העמק": "north", "migdal haemek": "north",
    "עפולה": "north", "afula": "north",
    "טבריה": "north", "tiberias": "north",
    "צפת": "north", "safed": "north", "tzfat": "north",
    "ראש פינה": "north", "rosh pina": "north", "חצור הגלילית": "north",
    "קצרין": "north", "katzrin": "north",
    "נהריה": "north", "nahariya": "north",
    "מעלות": "north", "מעלות תרשיחא": "north", "maalot": "north", "maalot tarshiha": "north",
    "עכו": "north", "acre": "north", "akko": "north",
    "כרמיאל": "north", "karmiel": "north",
    "קרית שמונה": "north", "קריית שמונה": "north", "kiryat shmona": "north",
    "בית שאן": "north", "beit shean": "north",
    "עוספיא": "north", "עוספיה": "north", "usfiya": "north",
    "דלית אל כרמל": "north", "דאלית אל כרמל": "north", "daliyat al karmel": "north",
    "שפרעם": "north", "שפר עמר": "north", "shefa amr": "north",
    "טמרה": "north", "tamra": "north",
    "סכנין": "north", "סחנין": "north", "sakhnin": "north",
    "ירכא": "north", "yarka": "north",
    "כפר תבור": "north", "kfar tavor": "north",
    "אום אל פחם": "north", "umm al fahm": "north",

    # מרכז (Center)
    "תל אביב": "center", "תל אביב יפו": "center", "תלאביב": "center", "יפו": "center",
    "tel aviv": "center", "tel aviv yafo": "center", "tlv": "center", "jaffa": "center",
    "ירושלים": "center", "jerusalem": "center", "מבשרת ציון": "center", "אבו גוש": "center",
    "בית שמש": "center", "beit shemesh": "center", "מעלה אדומים": "center",
    "רמת גן": "center", "ramat gan": "center",
    "גבעתיים": "center", "givatayim": "center",
    "חולון": "center", "holon": "center", "אזור": "center", "azor": "center",
    "בת ים": "center", "bat yam": "center",
    "פתח תקווה": "center", "פתח תקוה": "center", "petah tikva": "center",
    "בני ברק": "center", "bnei brak": "center",
    "קרית אונו": "center", "קריית אונו": "center", "kiryat ono": "center",
    "אור יהודה": "center", "or yehuda": "center",
    "יהוד": "center", "יהוד מונוסון": "center", "yehud": "center", "yehud monosson": "center",
    "ראש העין": "center", "rosh haayin": "center",
    "גבעת שמואל": "center", "givat shmuel": "center",
    "גני תקווה": "center", "ganei tikva": "center",
    "סביון": "center", "savyon": "center",
    "שוהם": "center", "shoham": "center",

    # השרון (Sharon)
    "נתניה": "sharon", "netanya": "sharon", "פולג": "sharon",
    "הרצליה": "sharon", "herzliya": "sharon", "הרצליה פיתוח": "sharon",
    "כפר סבא": "sharon", "kfar saba": "sharon",
    "רעננה": "sharon", "raanana": "sharon",
    "הוד השרון": "sharon", "hod hasharon": "sharon",
    "רמת השרון": "sharon", "ramat hasharon": "sharon",
    "כפר שמריהו": "sharon", "kfar shmaryahu": "sharon",
    "קדימה": "sharon", "קדימה צורן": "sharon", "צורן": "sharon", "kadima": "sharon", "kadima zoran": "sharon",
    "תל מונד": "sharon", "tel mond": "sharon",
    "פרדסיה": "sharon", "pardesiya": "sharon",
    "אבן יהודה": "sharon", "even yehuda": "sharon",
    "בני דרור": "sharon", "bnei dror": "sharon",
    "חדרה": "sharon", "hadera": "sharon",
    "אור עקיבא": "sharon", "or akiva": "sharon",
    "קיסריה": "sharon", "caesarea": "sharon",
    "זכרון יעקב": "sharon", "זיכרון יעקב": "sharon", "zichron yaakov": "sharon",
    "בנימינה": "sharon", "בנימינה גבעת עדה": "sharon", "גבעת עדה": "sharon", "binyamina": "sharon",
    "פרדס חנה": "sharon", "פרדס חנה כרכור": "sharon", "pardes hanna": "sharon",
    "חריש": "sharon", "harish": "sharon",
    "כפר יונה": "sharon", "kfar yona": "sharon",
    "משמר השרון": "sharon", "עמק חפר": "sharon", "גן שמואל": "sharon", "בית יצחק": "sharon",
    "טייבה": "sharon", "טירה": "sharon", "כפר קאסם": "sharon", "קלנסווה": "sharon",
    "באקה אל גרביה": "sharon", "באקה אל ערביה": "sharon",

    # השפלה (Shfela)
    "ראשון לציון": "shfela", "rishon lezion": "shfela",
    "רחובות": "shfela", "rehovot": "shfela",
    "לוד": "shfela", "lod": "shfela",
    "רמלה": "shfela", "ramla": "shfela",
    "נס ציונה": "shfela", "ness ziona": "shfela",
    "יבנה": "shfela", "yavne": "shfela",
    "מודיעין": "shfela", "מודיעין מכבים רעות": "shfela", "modiin": "shfela",
    "באר יעקב": "shfela", "beer yaakov": "shfela",
    "גדרה": "shfela", "gedera": "shfela",
    "מזכרת בתיה": "shfela", "mazkeret batya": "shfela",
    "קרית עקרון": "shfela", "קריית עקרון": "shfela",

    # הדרום (South)
    "אשדוד": "south", "ashdod": "south",
    "גן יבנה": "south", "gan yavne": "south",
    "קרית מלאכי": "south", "קריית מלאכי": "south", "kiryat malakhi": "south",
    "אשקלון": "south", "ashkelon": "south",
    "באר שבע": "south", "beer sheva": "south",
    "עומר": "south", "omer": "south", "להבים": "south", "מיתר": "south",
    "רהט": "south", "rahat": "south",
    "אילת": "south", "eilat": "south",
    "נתיבות": "south", "netivot": "south",
    "שדרות": "south", "sderot": "south",
    "ערד": "south", "arad": "south",
    "קרית גת": "south", "קריית גת": "south", "kiryat gat": "south",
    "דימונה": "south", "dimona": "south",
    "אופקים": "south", "ofakim": "south",
}


def get_region_by_city(city_name: str) -> Optional[str]:
    if not city_name:
        return None

    normalized = city_name.strip()
    normalized = "".join(ch for ch in normalized if unicodedata.category(ch) != "Cf")
    normalized = re.sub(r"[\'\"׳״\u2018\u2019\u201C\u201D]", "", normalized)
    normalized = normalized.replace("-", " ")
    normalized = re.sub(r"\s+", " ", normalized).strip().lower()

    return REGIONS.get(normalized)
