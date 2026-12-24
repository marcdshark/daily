import sys,zipfile,re
z=zipfile.ZipFile(sys.argv[1]); print(z.namelist(), z.testzip())
n=[n for n in z.namelist() if n.endswith('.xml')][0]
t=z.read(n).decode('utf8'); open(sys.argv[2],'w').write(t)
print(len(t),len(re.findall('<ref ',t)))
i=t.find('<section ',3000000); print(t[i:i+2500])
