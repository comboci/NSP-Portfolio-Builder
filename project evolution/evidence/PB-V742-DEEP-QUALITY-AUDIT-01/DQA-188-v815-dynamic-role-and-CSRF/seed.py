import os,sqlite3,base64,hashlib,struct,uuid
from pathlib import Path
p=Path(os.environ['PB_TEST_SQLITE']).resolve();assert p.is_relative_to(Path(os.environ['PB_LAB']).resolve()) and (Path(os.environ['PB_LAB'])/'.pb-disposable').read_text()=='PB-I18N-FULL-RECOVERY-01'
password=os.urandom(18).hex();salt=os.urandom(16);sub=hashlib.pbkdf2_hmac('sha512',password.encode(),salt,210000,32)
h=base64.b64encode(b'\x01'+struct.pack('>III',2,210000,len(salt))+salt+sub).decode()
with sqlite3.connect(p) as q:
 q.execute('INSERT INTO PB_User(UserName,PasswordHash,Role,MustChangePassword,SessionStamp,Enabled) VALUES(?,?,?,?,?,?)',('qa-reader',h,'reader',0,str(uuid.uuid4()),1))
(Path(os.environ['HOME'])/'fixture-reader-password').write_text(password)
os.chmod(Path(os.environ['HOME'])/'fixture-reader-password',0o600)
