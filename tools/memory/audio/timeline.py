# Picture timeline for the memory-shop short. Mirrors video/src/ms/story.ts (frames at 30 fps).
FPS = 30
TOTAL = 1822
DUR = TOTAL / FPS                    # 60.733 s
fr = lambda f: f / FPS

SHOTS = {  # id: (first frame, end frame)
    1: (0, 79), 2: (79, 196), 3: (196, 268), 4: (268, 420), 5: (420, 519), 6: (519, 609),
    7: (609, 720), 8: (720, 822), 9: (822, 909), 10: (909, 1029), 11: (1029, 1200),
    12: (1200, 1305), 13: (1305, 1377), 14: (1377, 1434), 15: (1434, 1501),
    16: (1501, 1590), 17: (1590, 1746), 18: (1746, TOTAL),
}

# word landmarks from the Drive take (out/memoryshop/voice/words.json), seconds
W = dict(
    shop=1.43, nobody=2.95, best=7.79, jack=8.60, forgetting=10.85, forgot_me=13.10,
    own_name=16.76, called=17.92, hospital=21.76, truth=24.01, leo=26.07, sick=26.88,
    selling=28.01, treatment=29.53, nothing_left=31.06, mothers=32.88, too_young=35.77,
    only_way=37.20, walked_out=40.39, cried=43.32, sold_birthday=45.78, mattered=48.20,
    bill=49.64, dont_remember=50.59, remember_jack=52.72, understood=55.34, live=60.12,
)


def shot_t(i):
    a, b = SHOTS[i]
    return fr(a), fr(b)


def shot_at(t):
    f = t * FPS
    for i, (a, b) in SHOTS.items():
        if a <= f < b:
            return i
    return 18


# shot names for the cue sheet
NAMES = {
    1: "hook: the shop on the square", 2: "nobody goes inside", 3: "the two of them, walking",
    4: "classroom, he forgets", 5: "her face", 6: "his own name", 7: "hospital corridor",
    8: "the truth in the ward", 9: "selling at the counter", 10: "Leo and the drawing",
    11: "the photo he cannot sell", 12: "empty-handed, night street", 13: "the bill",
    14: "she decides", 15: "the birthday memory", 16: "she pays", 17: "she remembers him",
    18: "so his brother could live",
}
