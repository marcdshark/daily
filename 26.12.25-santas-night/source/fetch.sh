#!/bin/sh
# the data the sums start from, into santa/dl/ (about 2.8 GB to download, about 8 GB unpacked)
set -e
cd "$(dirname "$0")"; mkdir -p santa/dl; cd santa/dl
WB=https://api.worldbank.org/v2
curl -fL "$WB/country?format=json&per_page=400" -o countries.json
curl -fL "$WB/country/all/indicator/SP.POP.0014.TO?date=2025&format=json&per_page=400" -o kids.json
curl -fL "$WB/country/all/indicator/SP.POP.TOTL?date=2025&format=json&per_page=400" -o pop.json
curl -fL https://www.un.org/development/desa/pd/sites/www.un.org.development.desa.pd/files/undesa_pd_2022_hh-size-composition.xlsx -o hh2022.xlsx -A generic-client   # the UN server refuses curl's own name
K=https://geodata-eu-central-1-kontur-public.s3.amazonaws.com/kontur_datasets
curl -fL $K/kontur_population_20261201_r6.gpkg.gz | gunzip > kontur_population_20261201_r6.gpkg
curl -fL $K/kontur_population_20261201.gpkg.gz | gunzip > kontur_400m.gpkg
