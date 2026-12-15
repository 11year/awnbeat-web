function revealAnswer() {
  const answer = document.getElementById(location.hash.slice(1));
  if (answer?.matches("#questions details")) answer.open = true;
}
revealAnswer();
window.addEventListener("hashchange", revealAnswer);
