import os
S = os.path.dirname(os.path.abspath(__file__))
t = open(os.path.join(S, "compose.py"), encoding="utf-8").read()
rep = [('O = r"D:\\taxo-scratch\\1104703f\\wout"\n', 'O = r"D:\\taxo-scratch\\1104703f\\wout-g"\n'),
       ('LT = os.path.join(O, "letters")', 'LT = r"D:\\taxo-scratch\\1104703f\\wout\\letters"'),
       ('f"{app}-bg2048.png"', 'f"{app}-bg2048-g.png"')]
for a, b in rep:
    assert a in t, a
    t = t.replace(a, b)
open(os.path.join(S, "compose2.py"), "w", encoding="utf-8").write(t)
print("ok")
