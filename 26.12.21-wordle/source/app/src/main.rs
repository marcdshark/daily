//! Reads "GUESS ANSWER" from stdin and prints the colour of each tile.
use std::io::Read;

fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    let mut it = s.split_whitespace();
    let g: Vec<u8> = it.next().unwrap().bytes().collect();
    let a: Vec<u8> = it.next().unwrap().bytes().collect();
    let r = scorer::score(g[0], g[1], g[2], g[3], g[4], a[0], a[1], a[2], a[3], a[4]);
    let names = ["grey", "yellow", "green"];
    let out: Vec<&str> = r.iter().map(|k| names[*k as usize]).collect();
    println!("{}", out.join(" "));
}
