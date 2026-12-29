# The hero photo: sighting 2898, cropped and scaled to 1080 x 1350. Writes hero-2898.png. Run after keep.py.
from PIL import Image
Image.open('keep/full/2898.jpg').convert('RGB').crop((837,440,2085,2000)).resize((1080,1350),Image.LANCZOS).save('hero-2898.png')
