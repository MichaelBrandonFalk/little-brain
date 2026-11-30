const thoughts = ['“Have you felt the sunshine?”', '“Get up and stretch. There’s room to breathe.”', '“Have you had a tasty meal lately?”', '“A little sip of water?”', '“Get up and walk around. Your next thought can wait.”', '“Put your feet in the dirt, if that sounds lovely.”'];
let index = 0;
document.getElementById('another').addEventListener('click', () => { index = (index + 1) % thoughts.length; document.getElementById('prompt').textContent = thoughts[index]; });
document.getElementById('prompt').setAttribute('aria-live', 'polite');
