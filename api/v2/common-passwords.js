// Local denylist: 200 common passwords and obvious variants; no network dependency.
export const COMMON_PASSWORDS = new Set(`
123456 123456789 12345 qwerty password 12345678 111111 123123 1234567890 1234567
qwerty123 000000 1q2w3e aa123456 1234 abc123 password1 123qwe 123321 qwertyuiop
iloveyou 654321 666666 987654321 123 123456a a123456 1qaz2wsx 121212 123abc
qazwsx admin 123654 555555 7777777 welcome 888888 princess dragon password123
sunshine 123456q 1q2w3e4r football 12345678910 987654 letmein monkey 112233 azerty
superman asdfghjkl michael shadow master killer trustno1 jordan harley hunter
batman test jennifer jessica charlie thomas tigger robert access love
summer winter spring autumn internet service computer freedom secret whatever
passw0rd passw0rd1 p@ssw0rd p@ssword pa55word password12 password1234 password12345 password123456 password123456789
qwerty12345 qwerty123456 qwertyuiop123 qwertyuiop1 12345678901 123456789012 123456789123 123456789abc abcdefghij abcdefghijklmnopqrstuvwxyz
iloveyou123 iloveyou1234 iloveyou12345 iloveyou123456 iloveyou1 administrator admin123 admin123456 admin123456789 administrator123
welcome123 welcome1234 welcome12345 welcome123456 letmein123 letmein1234 sunshine123 sunshine1234 princess123 princess1234
football123 football1234 superman123 superman1234 dragon123 dragon1234 monkey123 monkey1234 computer123 computer1234
changeme changeme123 changeme1234 changeit changepassword default default123 defaultpassword test123 test123456
test123456789 testing123 testing1234 testing12345 1111111111 111111111111 0000000000 000000000000 1234512345 123123123123
123456123456 1234567899 12345678900 123456789! 123456789@ 123456789# 123456789a 123456789b 123456789q 123456789z
password! password!! password!!! password123! password123@ password123# password2020 password2021 password2022 password2023
password2024 password2025 password2026 qwerty2020 qwerty2021 qwerty2022 qwerty2023 qwerty2024 qwerty2025 qwerty2026
matkhau matkhau123 matkhau1234 matkhau12345 matkhau123456 anhyeuem anhyeuem123 anhyeuem1234 emyeuanh emyeuanh123
vietnam vietnam123 vietnam1234 vietnam12345 vietnam123456 hoang123456 nguyen123456 tran123456 ngoc123456 adminadmin
`.trim().split(/\s+/));
